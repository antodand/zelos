import { connectionPage } from '../../lib/connection';
import type { RequestHandler } from './$types';
export const GET: RequestHandler = ({ url }) => connectionPage(url.searchParams.has('unconfirmed'));
