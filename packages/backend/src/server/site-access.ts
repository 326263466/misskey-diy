/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { AuthenticationError } from '@/server/api/AuthenticateService.js';
import type { AuthenticateService } from '@/server/api/AuthenticateService.js';
import type { MiLocalUser } from '@/models/User.js';
import type { FastifyReply, FastifyRequest } from 'fastify';

declare module 'fastify' {
	interface FastifyContextConfig {
		siteAccess?: 'html' | 'content';
	}
	interface FastifyRequest {
		siteUser?: MiLocalUser | null;
	}
}

export const SITE_LOGIN_REQUIRED_ERROR = {
	code: 'LOGIN_REQUIRED',
	message: 'Please sign in to access this site.',
	id: 'b4e18dd4-a9c9-4d02-8b42-622abecdf69c',
	kind: 'client',
} as const;

export async function authenticateSiteRequest(request: Pick<FastifyRequest, 'headers'>, authenticateService: Pick<AuthenticateService, 'authenticate'>): Promise<MiLocalUser | null> {
	const token = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? '')?.[1];
	if (!token) return null;
	try {
		const [user] = await authenticateService.authenticate(token);
		return user && user.host == null && !user.isSuspended && !user.isDeleted ? user : null;
	} catch (error) {
		if (error instanceof AuthenticationError) return null;
		throw error;
	}
}

export function requireSiteLogin(reply: FastifyReply): FastifyReply {
	return reply.code(401)
		.header('WWW-Authenticate', 'Bearer realm="Misskey"')
		.header('Cache-Control', 'private, no-store')
		.send({ error: SITE_LOGIN_REQUIRED_ERROR });
}
