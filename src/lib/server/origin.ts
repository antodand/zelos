import { BlockList, isIP } from 'node:net';

const lan = new BlockList();
lan.addSubnet('10.0.0.0', 8);
lan.addSubnet('172.16.0.0', 12);
lan.addSubnet('192.168.0.0', 16);
lan.addSubnet('127.0.0.0', 8);
lan.addSubnet('fc00::', 7, 'ipv6');

export function validOrigin(value: string | undefined) {
	if (!value || !URL.canParse(value)) return false;
	const url = new URL(value);
	if (
		(value !== url.origin &&
			!(url.protocol === 'http:' && !url.port && value === url.origin + ':80')) ||
		['0.0.0.0', '[::]'].includes(url.hostname) ||
		url.hostname.includes('*')
	)
		return false;
	if (url.protocol === 'https:') return true;
	if (url.protocol !== 'http:') return false;
	if (url.hostname === 'localhost' || url.hostname === '[::1]') return true;
	const address = url.hostname.replace(/^\[|\]$/g, '');
	if (isIP(address) === 4) return lan.check(address);
	return /^f[cd]/.test(address) && isIP(address) === 6 && lan.check(address, 'ipv6');
}
