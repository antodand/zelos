import { argon2id, hash, verify } from 'argon2';
import { newSecret } from './store.ts';

export const hashPassword = (value: string) =>
	hash(value, { type: argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });

let dummy: Promise<string> | undefined;
export async function checkPassword(password: string, passwordHash?: string) {
	const target = passwordHash ?? (await (dummy ??= hashPassword(newSecret())));
	return (await verify(target, password)) && Boolean(passwordHash);
}
