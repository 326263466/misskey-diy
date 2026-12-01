/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Check, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { MiChannel } from './Channel.js';
import { MiUser } from './User.js';
import { id } from './util/id.js';

@Entity('channel_membership')
@Index('IDX_channel_membership_user', ['userId'])
@Check('CHK_channel_membership_type', '"listingType" IN (\'exclusive\', \'paid\')')
export class MiChannelMembership {
	@PrimaryColumn({ ...id(), primaryKeyConstraintName: 'PK_channel_membership' })
	public channelId: MiChannel['id'];

	@ManyToOne(() => MiChannel, { onDelete: 'CASCADE' })
	@JoinColumn({ foreignKeyConstraintName: 'FK_channel_membership_channel' })
	public channel: MiChannel | null;

	@PrimaryColumn({ ...id(), primaryKeyConstraintName: 'PK_channel_membership' })
	public userId: MiUser['id'];

	@ManyToOne(() => MiUser, { onDelete: 'CASCADE' })
	@JoinColumn({ foreignKeyConstraintName: 'FK_channel_membership_user' })
	public user: MiUser | null;

	@PrimaryColumn({ type: 'varchar', length: 16, primaryKeyConstraintName: 'PK_channel_membership' })
	public listingType: Exclude<MiChannel['listingType'], 'free'>;
}
