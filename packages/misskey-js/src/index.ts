import Stream, { Connection } from './streaming.js';
import * as consts from './consts.js';

export {
	Stream,
	Connection as ChannelConnection,
};

export const permissions = consts.permissions;
export const CONTENT_LIMITS = consts.CONTENT_LIMITS;
export const DEFAULT_ARTICLE_TAGS = consts.DEFAULT_ARTICLE_TAGS;
export const notificationTypes = consts.notificationTypes;
export const noteVisibilities = consts.noteVisibilities;
export const mutedNoteReasons = consts.mutedNoteReasons;
export const followingVisibilities = consts.followingVisibilities;
export const followersVisibilities = consts.followersVisibilities;
export const moderationLogTypes = consts.moderationLogTypes;
export const rolePolicies = consts.rolePolicies;
export const queueTypes = consts.queueTypes;
export const reversiUpdateKeys = consts.reversiUpdateKeys;

// api extractor not supported yet
//export * as api from './api.js';
//export * as entities from './entities.js';
import * as api from './api.js';
import * as entities from './entities.js';
import * as acct from './acct.js';
import * as note from './note.js';
import { nyaize } from './nyaize.js';
export { api, entities, acct, note, nyaize };
export { ARTICLE_READ_MIN_PROGRESS, getArticleReadThreshold } from './article-reading.js';

//#region standalone types
import type { Endpoints } from './api.types.js';
import type { StreamEvents, IStream, IChannelConnection } from './streaming.js';
import type { Channels } from './streaming.types.js';
import type { Acct } from './acct.js';

export type {
	Endpoints,
	Channels,
	Acct,
	StreamEvents,
	IStream,
	IChannelConnection,
};
//#endregion
