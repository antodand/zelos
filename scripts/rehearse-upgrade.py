"""Exercise a versioned SQLite upgrade and rollback using disposable local projects."""

import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
VERSION = json.loads((ROOT / "package.json").read_text())["version"]
RELEASE = f"zelos:{VERSION}"


def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def rehearsal(directory):
    project = "zelos-rehearsal-" + secrets.token_hex(8)
    recovery = project + "-recovered"
    next_image = project + ":migration-fixture"
    compose_file = directory / "compose.yaml"
    shutil.copy(ROOT / "compose.yaml", compose_file)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]

    def compose(name, image, *args, **kwargs):
        env = dict(os.environ, ZELOS_IMAGE=image, ZELOS_PORT=str(port),
                   ZELOS_ORIGIN=f"http://127.0.0.1:{port}", ZELOS_TRUSTED_PROXY_IP="",
                   ZELOS_BIND_IP="127.0.0.1", ZELOS_DATA_VOLUME=f"{name}_zelos_data")
        return run("docker", "compose", "-f", str(compose_file), "-p", name,
                   *args, env=env, stdout=subprocess.PIPE, **kwargs).stdout

    def start(name, image):
        compose(name, image, "up", "-d", "--wait", "--wait-timeout", "60",
                "--pull", "never", "--no-build", "app")

    def admin(name, image, command):
        return compose(name, image, "exec", "-T", "app", "node",
                       "scripts/maintenance.ts", command)

    def probe(image, sql):
        return compose(project, image, "exec", "-T", "app", "node", "--input-type=module",
                       "-e", "import Database from 'better-sqlite3'; "
                       "const db = new Database(process.env.ZELOS_DB_PATH); " + sql)

    # This image differs from the release only by an additive test migration.
    context = directory / "fixture"
    context.mkdir()
    journal = json.loads((ROOT / "drizzle/meta/_journal.json").read_text())
    previous = journal["entries"][-1]
    journal["entries"].append(dict(previous, idx=previous["idx"] + 1,
                                   when=previous["when"] + 1, tag="qa_upgrade"))
    (context / "_journal.json").write_text(json.dumps(journal))
    (context / "qa_upgrade.sql").write_text("CREATE TABLE qa_upgrade (id INTEGER PRIMARY KEY);")
    (context / "Dockerfile").write_text(
        f"FROM {RELEASE}\nCOPY _journal.json /app/drizzle/meta/\n"
        "COPY qa_upgrade.sql /app/drizzle/\n"
    )
    run("docker", "image", "inspect", RELEASE, stdout=subprocess.DEVNULL)
    run("docker", "build", "--network", "none", "-t", next_image, str(context))

    try:
        start(project, RELEASE)
        probe(RELEASE, "db.exec(\"INSERT INTO activities VALUES "
              "(1,'Synthetic reading','code',0,1,'pages',1,0); "
              "INSERT INTO activity_periods VALUES (1,1,'2024-02-29',NULL); "
              "INSERT INTO daily_entries VALUES (1,'2024-02-29',0,3.5,'qa')\");")
        before = json.loads(admin(project, RELEASE, "export"))
        assert before["entries"][0]["amount"] == 3.5
        compose(project, RELEASE, "stop", "app")
        rescue = compose(project, RELEASE, "run", "--rm", "--no-deps", "-T", "app",
                         "node", "scripts/maintenance.ts", "backup").decode().strip()
        compose(project, RELEASE, "cp", f"app:{rescue}", str(directory / "rescue.sqlite"))
        start(project, next_image)
        probe(next_image, "db.prepare('SELECT id FROM qa_upgrade').all();")
        assert json.loads(admin(project, next_image, "export")) == before

        path = compose(project, next_image, "exec", "-T", "app", "sh", "-ec",
                       'set -- /app/data/backups/before-migration-*/zelos.sqlite; '
                       'test "$#" = 1 && test -s "$1" && echo "$1"').decode().strip()
        compose(project, next_image, "stop", "app")
        saved = directory / "before-upgrade.sqlite"
        compose(project, next_image, "cp", f"app:{path}", str(saved))

        # Use the original image's real startup command against the newer schema.
        try:
            compose(project, RELEASE, "run", "--rm", "--no-deps", "-T", "app",
                    stderr=subprocess.PIPE, timeout=15)
        except subprocess.CalledProcessError as error:
            if b"migration history does not match" not in error.stderr:
                raise
        else:
            raise RuntimeError("Old release accepted an incompatible database")

        with saved.open("rb") as backup:
            compose(recovery, RELEASE, "run", "--rm", "--no-deps", "-T", "app",
                    "node", "scripts/maintenance.ts", "restore", stdin=backup)
        start(recovery, RELEASE)
        assert json.loads(admin(recovery, RELEASE, "export")) == before
        print(f"Upgrade and paired rollback passed. Test projects: {project}, {recovery}.")
    finally:
        for name in (project, recovery):
            compose(name, RELEASE, "stop", "app")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="zelos-rehearsal-") as work:
        rehearsal(Path(work))
