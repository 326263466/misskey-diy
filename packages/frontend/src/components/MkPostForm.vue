<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	v-if="!commentMode"
	:class="[$style.root, $style.withInitialRows, { [$style.rootMaximized]: maximized, [$style.rootMobile]: mobileLayout, [$style.withChannel]: channel != null, [$style.fixedMode]: fixed, [$style.docked]: docked }]"
	:style="{ '--MI-postForm-initialRows': bodyRows }"
	@dragover.stop="onDragover"
	@drop.stop="onDrop"
	@compositionstart="composing = true"
	@compositionend="composing = false"
>
	<header v-if="!fixed && !docked" :class="$style.header">
		<div :class="$style.headerLeft">
			<slot name="headerLeading">
				<button v-if="!fixed" v-tooltip="i18n.ts.cancel" :class="$style.cancel" class="_button _iconButton" :aria-label="i18n.ts.cancel" @click="cancel"><i class="ti ti-x"></i></button>
			</slot>
			<button ref="accountMenuEl" v-click-anime v-tooltip="userName(postAccount ?? $i)" class="_button" :class="$style.accountButton" :aria-label="i18n.ts.account" :disabled="isEditing || redPacket != null" @click="openAccountMenu">
				<img :class="$style.avatar" :src="getUserAvatar(postAccount ?? $i).avatarUrl" alt="" style="border-radius: 100%;"/>
			</button>
		</div>
		<div v-if="!commentMode" :class="$style.headerRight">
			<template v-if="!(props.channel != null && fixed)">
				<button v-if="targetChannel == null || canChooseChannel" ref="visibilityButton" :class="['_button', $style.headerRightItem, $style.visibility]" :aria-label="visibilityLabel" :disabled="isEditing || targetChannel != null || redPacketConfirming || pendingRedPacketPost != null" @click="setVisibility()">
					<span v-tooltip="visibilityLabel" :class="$style.visibilityIcon">
						<i v-if="visibility === 'public'" class="ti ti-world"></i>
						<i v-if="visibility === 'home'" class="ti ti-home"></i>
						<i v-if="visibility === 'followers'" class="ti ti-lock"></i>
						<i v-if="visibility === 'specified'" class="ti ti-mail"></i>
					</span>
					<span :class="$style.headerRightButtonText">{{ i18n.ts._visibility[visibility] }}</span>
				</button>
				<button v-else class="_button" :class="[$style.headerRightItem, $style.visibility]" :aria-label="targetChannel.name" disabled>
					<span v-tooltip="targetChannel.name" :class="$style.visibilityIcon"><i :class="navigationIcons.channels"></i></span>
					<span :class="$style.headerRightButtonText">{{ targetChannel.name }}</span>
				</button>
			</template>
			<!-- 频道帖子固定不参与联合，开关没有意义 -->
			<button v-if="!mobileLayout && targetChannel == null && visibility !== 'specified' && redPacket == null && !editingNote?.redPacket" v-tooltip="i18n.ts._visibility.disableFederation" class="_button" :class="[$style.headerRightItem, { [$style.danger]: localOnly }]" :aria-label="i18n.ts._visibility.disableFederation" :aria-pressed="localOnly" :disabled="isEditing || redPacket != null" @click="toggleLocalOnly">
				<span v-if="!localOnly"><i class="ti ti-rocket"></i></span>
				<span v-else><i class="ti ti-rocket-off"></i></span>
			</button>
			<button v-if="canMaximize && !mobileLayout" v-tooltip="maximizeTitle" :aria-label="maximizeTitle" :aria-pressed="maximized" class="_button" :class="$style.headerRightItem" @click="toggleMaximize">
				<i v-if="maximized" class="ti ti-arrows-minimize"></i>
				<i v-else class="ti ti-arrows-maximize"></i>
			</button>
			<button ref="otherSettingsButton" v-tooltip="i18n.ts.other" class="_button" :class="$style.headerRightItem" :aria-label="i18n.ts.other" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" @click="showOtherSettings"><i class="ti ti-dots"></i></button>
			<button v-if="!commentMode && !fixed && !docked" ref="submitButtonEl" v-click-anime class="_button" :class="$style.submit" :disabled="!canPost" data-testid="post-form-submit" @click="post">
				<div :class="$style.submitInner">
					<i v-if="posted" class="ti ti-check"></i>
					<MkEllipsis v-else-if="posting"/>
					<template v-else>{{ submitText }}</template>
				</div>
			</button>
		</div>
	</header>
	<div :class="$style.body">
		<MkNoteSimple v-if="renoteTargetNote && renoteTargetNote.id !== replyTargetNote?.id" :class="$style.targetNote" :note="renoteTargetNote" compact/>
		<div v-if="quoteId" :class="$style.withQuote"><i class="ti ti-quote"></i> {{ i18n.ts.quoteAttached }}<button v-if="!isEditing" v-tooltip="i18n.ts.remove" class="_button _iconButton" :aria-label="i18n.ts.remove" @click="quoteId = null; renoteTargetNote = null;"><i class="ti ti-x"></i></button></div>
		<div v-if="!commentMode && visibility === 'specified'" :class="$style.toSpecified">
			<span style="margin-right: 8px;">{{ i18n.ts._postForm.visibleUsers }}</span>
			<div :class="$style.visibleUsers">
				<span v-for="u in visibleUsers" :key="u.id" :class="$style.visibleUser">
					<MkAcct :user="u"/>
					<button v-if="!isEditing" v-tooltip="i18n.ts.remove" class="_button _iconButton" :aria-label="i18n.ts.remove" style="padding: 4px 8px;" @click="removeVisibleUser(u.id)"><i class="ti ti-x"></i></button>
				</span>
				<button v-if="!isEditing" v-tooltip="i18n.ts.add" class="_buttonPrimary" :aria-label="i18n.ts.add" style="padding: 4px; border-radius: 8px;" @click="addVisibleUser"><i class="ti ti-plus ti-fw"></i></button>
			</div>
		</div>
		<MkInfo v-if="!docked && !commentMode && !store.r.tips.value.postForm" :class="$style.showHowToUse" closable @close="closeTip('postForm')">
			<button class="_textButton" @click="showTour">{{ i18n.ts._postForm.showHowToUse }}</button>
		</MkInfo>
		<MkInfo v-if="scheduledAt != null" :class="$style.scheduledAt">
			<I18n :src="i18n.ts.scheduleToPostOnX" tag="span">
				<template #x>
					<MkTime :time="scheduledAt" :mode="'detail'" style="font-weight: bold;"/>
				</template>
			</I18n> <button class="_textButton" @click="cancelSchedule()">{{ i18n.ts.cancel }}</button>
		</MkInfo>
		<MkInfo v-if="hasNotSpecifiedMentions" warn :class="$style.hasNotSpecifiedMentions">{{ i18n.ts.notSpecifiedMentionWarning }}<template v-if="!isEditing"> <button class="_textButton" @click="addMissingMention()">{{ i18n.ts.add }}</button></template></MkInfo>
		<div :class="$style.textOuter">
			<MkPostFormInput ref="bodyInput" v-model="text" :toolbar="false" :autocomplete="false" :inputClass="$style.text" :rows="bodyRows" :maxLength="maxTextLength" :textLength="textLength" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" :readonly="textAreaReadOnly" :placeholder="placeholder" @keydown="onKeydown" @keyup="onKeyup" @paste="onPaste" @compositionupdate="onCompositionUpdate" @compositionend="onCompositionEnd">
				<template #[metadataSlot]>
					<div :class="$style.channelRow">
						<div :class="$style.channelField">
							<template v-if="(channel == null || docked || isEditing) && (canChooseChannel || targetChannel || isEditing)">
								<span v-if="targetChannel" :class="[$style.channelChip, $style.channelSelected]">
									<button v-if="canChooseChannel" ref="channelButtonEl" type="button" class="_button" :class="$style.channelLabel" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" :aria-label="`${i18n.ts.selectChannel}: ${targetChannel.name}`" aria-haspopup="dialog" :aria-expanded="channelPickerOpen" data-testid="post-form-channel" @click="openChannelPicker"><i :class="navigationIcons.channels" aria-hidden="true"></i><span :class="$style.channelName">{{ targetChannel.name }}</span></button>
									<span v-else data-testid="post-form-channel-readonly" :class="$style.channelLabel" :title="i18n.ts._channelPicker.description"><i :class="navigationIcons.channels" aria-hidden="true"></i><span :class="$style.channelName">{{ targetChannel.name }}</span></span>
									<button v-if="canChooseChannel" type="button" class="_button" :class="$style.channelRemove" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" :aria-label="`${i18n.ts.remove}: ${targetChannel.name}`" @click="chooseChannel(null)"><i class="ti ti-x" aria-hidden="true"></i></button>
								</span>
								<button v-else-if="canChooseChannel" ref="channelButtonEl" type="button" class="_button" :class="$style.channelChip" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" :aria-label="i18n.ts.selectChannel" aria-haspopup="dialog" :aria-expanded="channelPickerOpen" data-testid="post-form-channel" @click="openChannelPicker">
									<i :class="navigationIcons.channels" aria-hidden="true"></i><span :class="$style.channelName">{{ i18n.ts.selectChannel }}</span><i class="ti ti-chevron-right" :class="[$style.channelArrow, { [$style.channelArrowOpen]: channelPickerOpen, [$style.channelArrowAnimated]: prefer.s.animation }]" aria-hidden="true"></i>
								</button>
								<span v-else :class="$style.channelChip" data-testid="post-form-channel-readonly"><i :class="navigationIcons.channels" aria-hidden="true"></i><span :class="$style.channelName">{{ i18n.ts._channelPicker.noChannel }}</span></span>
							</template>
						</div>
						<div :class="$style.topicField">
							<button v-if="docked" type="button" class="_button" :class="$style.topicPicker" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" :aria-label="i18n.ts.hashtags" aria-haspopup="dialog" :aria-expanded="topicsOpen" @click="openTopics"><i class="ti ti-hash" aria-hidden="true"></i><span>{{ i18n.ts.hashtags }}<span v-if="!withHashtags"> ({{ i18n.ts.optional }})</span></span><i class="ti ti-plus" aria-hidden="true"></i></button>
							<MkPostFormTopics ref="topicsEl" v-model="hashtags" v-model:enabled="withHashtags" :class="$style.topics" :disabled="!pageActive || !activated || posting || posted || redPacketConfirming || pendingRedPacketPost != null" @openChange="topicsOpen = $event" @empty="focusTopics"/>
						</div>
					</div>
				</template>
			</MkPostFormInput>
		</div>
		<XPostFormAttaches v-model="files" :class="$style.attaches" :editing="isEditing" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" :removable="commentAttachments" @detach="detachFile" @changeSensitive="updateFileSensitive" @changeName="updateFileName"/>
		<div v-if="uploader.items.value.length > 0" :class="$style.uploads">
			<MkTip k="postFormUploader">
				{{ i18n.ts._postForm.uploaderTip }}
			</MkTip>
			<MkUploaderItems :items="uploader.items.value" @showMenu="(item, ev) => showPerUploadItemMenu(item, ev)" @showMenuViaContextmenu="(item, ev) => showPerUploadItemMenuViaContextmenu(item, ev)"/>
		</div>
		<MkPoll v-if="editingNote?.poll" :class="$style.existingPoll" :noteId="editingNote.id" :multiple="editingNote.poll.multiple" :expiresAt="editingNote.poll.expiresAt" :choices="editingNote.poll.choices" :author="editingNote.user" :emojiUrls="editingNote.emojis" readOnly/>
		<div v-else-if="poll" :class="$style.pollAttachment">
			<button class="_button" :class="$style.pollSummary" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" aria-haspopup="dialog" :aria-expanded="pollDialogOpen" @click="editPoll">
				<span :class="$style.pollTitle"><i :class="navigationIcons.poll" aria-hidden="true"></i><span>{{ i18n.ts.poll }}</span></span>
				<span :class="$style.pollDetails">{{ poll.multiple ? i18n.ts._poll.multipleChoice : i18n.ts._poll.singleChoice }} · {{ i18n.tsx._poll.choiceCount({ n: poll.choices.length }) }}</span>
				<i class="ti ti-pencil" aria-hidden="true"></i>
			</button>
			<button class="_button _iconButton" :class="$style.pollRemove" :aria-label="i18n.ts._poll.removePoll" :disabled="posting || posted || pollDialogOpen || redPacketConfirming || pendingRedPacketPost != null" @click="poll = null"><i class="ti ti-x" aria-hidden="true"></i></button>
		</div>
		<MkInfo v-if="editingNote?.redPacket" :class="$style.existingPoll">{{ i18n.ts._redPacket.existingPacket }}</MkInfo>
		<section v-else-if="redPacket" :class="$style.redPacketAttachment" data-testid="post-form-red-packet">
			<MkRedPacket :redPacketId="redPacket.id" :authorId="$i.id" :redPacket="redPacket"/>
			<button type="button" class="_button" :class="$style.redPacketRemove" :aria-label="i18n.ts.remove" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" @click="removeRedPacket()"><i class="ti ti-x" aria-hidden="true"></i></button>
		</section>
		<MkInfo v-if="pendingRedPacketPost" :class="$style.existingPoll">{{ i18n.ts._redPacket.pendingLocked }}</MkInfo>
	</div>
	<footer ref="footerEl" :class="$style.footer">
		<div :class="$style.footerLeft">
			<button v-if="fixed || docked" ref="accountMenuEl" v-click-anime v-tooltip="userName(postAccount ?? $i)" class="_button" :class="$style.footerButton" :aria-label="i18n.ts.account" :disabled="isEditing || redPacket != null" @click="openAccountMenu">
				<img :class="$style.footerAvatar" :src="getUserAvatar(postAccount ?? $i).avatarUrl" alt=""/>
			</button>
			<button v-tooltip="i18n.ts.attachFile" type="button" class="_button" :class="$style.footerButton" :aria-label="i18n.ts.attachFile" aria-haspopup="menu" :disabled="fileSelectionDisabled" @click="chooseAttachment"><i class="ti ti-upload" aria-hidden="true"></i></button>
			<template v-if="!commentMode">
				<button v-tooltip="i18n.ts.poll" class="_button" :class="[$style.footerButton, { [$style.footerButtonActive]: poll }]" :aria-label="i18n.ts.poll" aria-haspopup="dialog" :aria-expanded="pollDialogOpen" :disabled="isEditing || posting || posted || redPacketConfirming || pendingRedPacketPost != null" @click="editPoll"><i :class="navigationIcons.poll" aria-hidden="true"></i></button>
				<button v-tooltip="i18n.ts._redPacket.title" class="_button" :class="[$style.footerButton, { [$style.footerButtonActive]: redPacket }]" :aria-label="i18n.ts._redPacket.title" :aria-pressed="redPacket != null" :disabled="isEditing || posting || posted || postAccount != null || pendingRedPacketPost != null" @click="toggleRedPacket"><i :class="navigationIcons.redPacket" aria-hidden="true"></i></button>
				<button ref="topicsButtonEl" v-tooltip="i18n.ts.hashtags" class="_button" :class="$style.footerButton" :aria-label="i18n.ts.hashtags" aria-haspopup="dialog" :aria-expanded="topicsOpen" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" @click="openTopics"><i class="ti ti-hash" aria-hidden="true"></i></button>
				<button v-if="showAddMfmFunction" v-tooltip="i18n.ts.addMfmFunction" :class="['_button', $style.footerButton]" :aria-label="i18n.ts.addMfmFunction" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" @click="insertMfmFunction"><i :class="navigationIcons.mfm" aria-hidden="true"></i></button>
				<button v-if="postFormActions.length > 0" v-tooltip="i18n.ts.plugins" class="_button" :class="$style.footerButton" :aria-label="i18n.ts.plugins" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" @click="showActions"><i class="ti ti-plug" aria-hidden="true"></i></button>
			</template>
			<button v-if="docked" v-tooltip="i18n.ts.emoji" :class="['_button', $style.footerButton]" :aria-label="i18n.ts.emoji" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" @click="insertEmoji"><i class="ti ti-mood-happy" aria-hidden="true"></i></button>
			<button v-if="docked && (targetChannel == null || canChooseChannel)" ref="visibilityButton" v-tooltip="visibilityLabel" type="button" class="_button" :class="$style.footerButton" :aria-label="visibilityLabel" :disabled="isEditing || targetChannel != null || redPacketConfirming || pendingRedPacketPost != null" @click="setVisibility()"><i :class="visibility === 'public' ? 'ti ti-world' : visibility === 'home' ? 'ti ti-home' : visibility === 'followers' ? 'ti ti-lock' : 'ti ti-mail'" aria-hidden="true"></i></button>
			<button v-if="docked" ref="otherSettingsButton" v-tooltip="i18n.ts.other" class="_button" :class="$style.footerButton" :aria-label="i18n.ts.other" aria-haspopup="menu" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" @click="showOtherSettings"><i class="ti ti-dots"></i></button>
		</div>
		<div :class="$style.footerRight">
			<button v-if="docked" type="button" class="_button" :class="$style.discard" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" @click="cancel">{{ i18n.ts.discard }}</button>
			<button v-if="fixed && !docked" ref="otherSettingsButton" v-tooltip="i18n.ts.other" class="_button" :class="$style.footerButton" :aria-label="i18n.ts.other" aria-haspopup="menu" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" @click="showOtherSettings"><i class="ti ti-dots"></i></button>
			<button v-if="!docked" v-tooltip="i18n.ts.emoji" :class="['_button', $style.footerButton]" :aria-label="i18n.ts.emoji" :disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null" @click="insertEmoji"><i class="ti ti-mood-happy" aria-hidden="true"></i></button>
			<button v-if="!commentMode && (fixed || docked)" ref="submitButtonEl" v-click-anime class="_button" :class="$style.submit" :disabled="!canPost" data-testid="post-form-submit" @click="post">
				<div :class="$style.submitInner">
					<i v-if="posted" class="ti ti-check"></i>
					<MkEllipsis v-else-if="posting"/>
					<template v-else>{{ submitText }}</template>
				</div>
			</button>
		</div>
	</footer>
	<aside v-if="docked && !store.r.tips.value.postForm" :class="$style.onboarding" :aria-label="i18n.ts._postForm.showHowToUse" data-testid="post-form-onboarding">
		<button type="button" class="_button" :class="$style.onboardingClose" :aria-label="i18n.ts.close" @click="dismissHelp"><kbd aria-hidden="true">esc</kbd><i class="ti ti-x" aria-hidden="true"></i></button>
		<div :class="$style.onboardingContent">
			<p>{{ i18n.ts._postForm._howToUse.content_description }}</p>
			<p>{{ i18n.ts._postForm._howToUse.toolbar_description }}</p>
			<p>{{ i18n.ts._postForm._howToUse.submit_description }}</p>
			<button type="button" class="_textButton" @click="showTour">{{ i18n.ts._postForm.showHowToUse }} <i class="ti ti-arrow-right" aria-hidden="true"></i></button>
		</div>
	</aside>
</div>
<MkCommentComposer
	v-else
	ref="commentInput"
	v-model="text"
	v-model:files="files"
	:inline="inlineReply"
	:maxLength="maxTextLength"
	:textLength="textLength"
	:rows="initialRows"
	:disabled="posting || posted || redPacketConfirming || pendingRedPacketPost != null"
	:readonly="textAreaReadOnly"
	:placeholder="placeholder"
	:autocomplete="false"
	managed
	@submit="post"
	@keydown="onKeydown"
	@keyup="onKeyup"
	@paste="onPaste"
	@compositionupdate="onCompositionUpdate"
	@compositionend="onCompositionEnd"
	@dragover.stop="onDragover"
	@drop.stop="onDrop"
>
	<template #before>
		<MkNoteSimple v-if="renoteTargetNote && renoteTargetNote.id !== replyTargetNote?.id" :note="renoteTargetNote" compact/>
		<MkInfo v-if="scheduledAt != null">{{ i18n.ts.schedulePost }} <MkTime :time="scheduledAt" mode="detail"/></MkInfo>
		<MkInfo v-if="hasNotSpecifiedMentions" warn>{{ i18n.ts.notSpecifiedMentionWarning }}<button v-if="!isEditing" type="button" class="_textButton" @click="addMissingMention()">{{ i18n.ts.add }}</button></MkInfo>
	</template>
	<template #attachments>
		<MkPostFormTopics v-if="withHashtags" ref="topicsEl" v-model="hashtags" v-model:enabled="withHashtags" :disabled="posting || posted" @openChange="topicsOpen = $event" @empty="focusTopics"/>
		<XPostFormAttaches v-model="files" :editing="isEditing" :disabled="posting || posted" removable @detach="detachFile" @changeSensitive="updateFileSensitive" @changeName="updateFileName"/>
		<MkUploaderItems v-if="uploader.items.value.length > 0" :items="uploader.items.value" @showMenu="showPerUploadItemMenu" @showMenuViaContextmenu="showPerUploadItemMenuViaContextmenu"/>
		<MkPoll v-if="editingNote?.poll" :noteId="editingNote.id" :multiple="editingNote.poll.multiple" :expiresAt="editingNote.poll.expiresAt" :choices="editingNote.poll.choices" :author="editingNote.user" :emojiUrls="editingNote.emojis" readOnly/>
	</template>
	<template #tools="{ toolClass }">
		<button v-tooltip="i18n.ts.emoji" type="button" class="_button" :class="toolClass" :aria-label="i18n.ts.emoji" :disabled="posting || posted || textAreaReadOnly" @click="insertEmoji"><i class="ti ti-mood-happy" aria-hidden="true"></i></button>
		<button v-tooltip="i18n.ts.attachFile" type="button" class="_button" :class="toolClass" :aria-label="i18n.ts.attachFile" aria-haspopup="menu" :disabled="fileSelectionDisabled" @click="chooseAttachment"><i class="ti ti-upload" aria-hidden="true"></i></button>
		<button v-if="withHashtags" ref="topicsButtonEl" v-tooltip="i18n.ts.hashtags" type="button" class="_button" :class="toolClass" :aria-label="i18n.ts.hashtags" aria-haspopup="dialog" :aria-expanded="topicsOpen" :disabled="posting || posted || textAreaReadOnly" @click="openTopics"><i class="ti ti-hash" aria-hidden="true"></i></button>
	</template>
	<template #actions="{ optionClass }">
		<label v-if="!inlineReply && replyTargetNote" :class="optionClass">
			<input v-model="publishReply" type="checkbox" :disabled="isEditing || posting || posted" data-testid="post-form-publish-reply">
			<span>{{ i18n.ts._postForm.alsoPublishToTimeline }}</span>
		</label>
		<MkButton primary small :disabled="!canPost" :wait="posting" type="submit" data-testid="post-form-submit">{{ inlineReply ? i18n.ts.reply : i18n.ts._article.publishComment }}</MkButton>
	</template>
</MkCommentComposer>
</template>

<script lang="ts" setup>
import { watch, nextTick, onMounted, defineAsyncComponent, inject, provide, shallowRef, ref, computed, useTemplateRef, onActivated, onDeactivated, onBeforeUnmount } from 'vue';
import * as mfm from 'mfm-js';
import * as Misskey from 'misskey-js';
import insertTextAtCursor from 'insert-text-at-cursor';
import { toASCII } from 'punycode.js';
import { host, url } from '@@/js/config.js';
import MkUploaderItems from './MkUploaderItems.vue';
import type { Ref, ShallowRef } from 'vue';
import type { PostFormProps } from '@/types/post-form.js';
import type { PostComposerDraft } from '@/utility/post-composer-session.js';
import type { MenuItem } from '@/types/menu.js';
import type { PollEditorModelValue } from '@/components/MkPollEditor.vue';
import type { UploaderItem } from '@/composables/use-uploader.js';
import MkPostFormInput from '@/components/MkPostFormInput.vue';
import MkCommentComposer from '@/components/MkCommentComposer.vue';
import { COMMENT_FILE_LIMIT } from '@/types/comments.js';
import MkButton from '@/components/MkButton.vue';
import MkPostFormTopics from '@/components/MkPostFormTopics.vue';
import XPostFormAttaches from '@/components/MkPostFormAttaches.vue';
import MkPollEditorDialog from '@/components/MkPollEditorDialog.vue';
import MkPoll from '@/components/MkPoll.vue';
import { redPacketError, redPacketRequestRejected } from '@/utility/red-packet.js';
import MkRedPacket from '@/components/MkRedPacket.vue';
import MkNoteSimple from '@/components/MkNoteSimple.vue';
import { unique } from '@/utility/array.js';
import { extractMentions } from '@/utility/extract-mentions.js';
import { formatTimeString } from '@/utility/format-time-string.js';
import { Autocomplete } from '@/utility/autocomplete.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { chooseDriveFile } from '@/utility/drive.js';
import { store } from '@/store.js';
import MkInfo from '@/components/MkInfo.vue';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { isBlockedRelationError } from '@/utility/user-blocking.js';
import { userName } from '@@/js/user.js';
import { ensureSignin, notesCount, incNotesCount } from '@/i.js';
import { getAccounts, getAccountMenu } from '@/accounts.js';
import { deepClone } from '@/utility/clone.js';
import MkRippleEffect from '@/components/MkRippleEffect.vue';
import { miLocalStorage } from '@/local-storage.js';
import { claimAchievement } from '@/utility/achievements.js';
import { emojiPicker } from '@/utility/emoji-picker.js';
import { mfmFunctionPicker } from '@/utility/mfm-function-picker.js';
import { prefer } from '@/preferences.js';
import { getPluginHandlers } from '@/plugin.js';
import { DI } from '@/di.js';
import { globalEvents } from '@/events.js';
import { checkDragDataType, getDragData } from '@/drag-and-drop.js';
import { useUploader } from '@/composables/use-uploader.js';
import { createDraftSession } from '@/utility/draft-session.js';
import { startTour } from '@/utility/tour.js';
import { closeTip } from '@/tips.js';
import { getNoteTopics } from '@/utility/note-topics.js';
import { MAX_TOPICS, parseTopics, uniqueTopics } from '@/utility/topic-picker.js';
import { getUserAvatar } from '@/utility/get-user-avatar.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { deviceKind } from '@/utility/device-kind.js';
import { readLegacyPostText } from '@/utility/legacy-post-content.js';

const $i = ensureSignin();

const props = withDefaults(defineProps<PostFormProps & {
	fixed?: boolean;
	autofocus?: boolean;
	freezeAfterPosted?: boolean;
	mock?: boolean;
	canMaximize?: boolean;
	docked?: boolean;
	sessionPersisted?: boolean;
	commentMode?: boolean;
	// 评论下方展开的回复框：不显示头像，提交按钮为“回复”。
	inlineReply?: boolean;
}>(), {
	initialVisibleUsers: () => [],
	autofocus: false,
	mock: false,
	initialLocalOnly: undefined,
});

// 最大化后要撑满窗口，必须由外层对话框放开宽高限制，所以状态跟父组件共享
const maximized = defineModel<boolean>('maximized', { default: false });
const initialRows = computed(() => Number.isInteger(props.initialRows) && props.initialRows! > 0 ? props.initialRows : undefined);
const metadataSlot = computed(() => props.docked ? 'header' : 'footer');
const bodyRows = computed(() => props.docked ? 1 : initialRows.value ?? 2);
const pageActive = inject(DI.pageActive, ref(true));
const mobileLayout = inject<Readonly<Ref<boolean>>>('mobileLayout', computed(() => deviceKind === 'smartphone' || window.innerWidth <= 500));
const activated = ref(true);
const menuCloseRequested = computed(() => !pageActive.value || !activated.value);
let activeEmojiPicker: ReturnType<typeof emojiPicker.show> | undefined;
onActivated(() => { activated.value = true; });
onDeactivated(() => { activated.value = false; });

provide(DI.mock, props.mock);

const emit = defineEmits<{
	(ev: 'sessionChange', draft: PostComposerDraft): void;
	(ev: 'posted'): void;
	(ev: 'cancel'): void;
	(ev: 'esc'): void;

	// Mock用
	(ev: 'fileChangeSensitive', fileId: string, to: boolean): void;
}>();

const bodyInput = useTemplateRef('bodyInput');
const commentInput = useTemplateRef('commentInput');
const textareaEl = computed(() => (props.commentMode ? commentInput.value : bodyInput.value)?.inputElement ?? null);
const topicsEl = useTemplateRef('topicsEl');
const topicsButtonEl = useTemplateRef('topicsButtonEl');
const topicsOpen = ref(false);
const channelButtonEl = useTemplateRef('channelButtonEl');
const channelPickerOpen = ref(false);
let disposeChannelPicker: (() => void) | undefined;
const visibilityButton = useTemplateRef('visibilityButton');
let disposeVisibilityPicker: (() => void) | undefined;
let visibilityPickerOpen = false;
let userSelection: AbortController | undefined;
let driveSelection: AbortController | undefined;
let disposeRedPacketDialog: (() => void) | undefined;
const redPacketDialogOpen = ref(false);
let redPacketSelection: AbortController | undefined;
const redPacketOwnerActive = computed(() => !disposed && pageActive.value && activated.value);
const otherSettingsButton = useTemplateRef('otherSettingsButton');
const accountMenuEl = useTemplateRef('accountMenuEl');
const footerEl = useTemplateRef('footerEl');
const submitButtonEl = useTemplateRef('submitButtonEl');

const posting = ref(false);
const posted = ref(false);
const editingNote = props.editingNote ? deepClone(props.editingNote) : undefined;
const isEditing = editingNote != null;
const editingTopics = editingNote ? getNoteTopics(editingNote) : null;
const editingText = editingTopics?.tags.length ? mfm.toString(editingTopics.nodes ?? []) : editingNote?.text ?? '';
const editingHashtags = editingTopics?.tags.map(tag => `#${tag}`).join(' ') ?? '';
const editSource = editingNote ? {
	text: editingNote.text ?? null,
	fileIds: [...(editingNote.fileIds ?? editingNote.files?.map(file => file.id) ?? [])],
	reactionAcceptance: editingNote.reactionAcceptance ?? null,
	channelId: editingNote.channelId ?? null,
} : undefined;
const text = ref(props.initialText ?? '');
const files = ref(props.initialFiles ?? []);
const poll = ref<PollEditorModelValue | null>(null);
const pollDialogOpen = ref(false);
const scheduleDialogOpen = ref(false);
let disposeScheduleDialog: (() => void) | undefined;
let disposePollDialog: (() => void) | undefined;
const redPacket = ref<Misskey.entities.RedPacketsCreateResponse | null>(null);
const redPacketConfirming = ref(false);
const pendingRedPacketPost = ref<Misskey.entities.NotesCreateRequest | null>(null);
const showAddMfmFunction = ref(prefer.s.enableQuickAddMfmFunction);
watch(showAddMfmFunction, () => prefer.commit('enableQuickAddMfmFunction', showAddMfmFunction.value));
const localOnly = ref(props.initialLocalOnly ?? (prefer.s.rememberNoteVisibility ? store.s.localOnly : prefer.s.defaultNoteLocalOnly));
const visibility = ref(props.initialVisibility ?? (prefer.s.rememberNoteVisibility ? store.s.visibility : prefer.s.defaultNoteVisibility));
const visibilityLabel = computed(() => `${i18n.ts.visibility}: ${i18n.ts._visibility[visibility.value]}`);
const visibleUsers = ref<Misskey.entities.UserLite[]>([]);
if (props.initialVisibleUsers) {
	props.initialVisibleUsers.forEach(u => pushVisibleUser(u));
}
const reactionAcceptance = ref(store.s.reactionAcceptance);
const scheduledAt = ref<number | null>(null);
const quoteId = ref<string | null>(null);
const hasNotSpecifiedMentions = ref(false);
const imeText = ref('');
const composing = ref(false);
const textAreaReadOnly = ref(false);
const justEndedComposition = ref(false);
const renoteTargetNote: ShallowRef<PostFormProps['renote'] | null> = shallowRef(editingNote?.renote ?? props.renote ?? props.initialNote?.renote);
const replyTargetNote: ShallowRef<PostFormProps['reply'] | null> = shallowRef(editingNote?.reply ?? props.reply ?? props.initialNote?.reply);
const targetChannel = shallowRef(editingNote?.channel ?? props.channel ?? replyTargetNote.value?.channel ?? props.initialNote?.channel);
const draftHasReply = ref(false);
const canChooseChannel = computed(() => editingNote
	? editingNote.replyId == null && editingNote.renoteId == null && ['public', 'home'].includes(editingNote.visibility)
	: props.channel == null && props.reply == null && props.renote == null && replyTargetNote.value == null && !draftHasReply.value && props.initialNote?.replyId == null && postRenoteId.value == null);
type ChannelAudience = { visibility: typeof visibility.value; localOnly: boolean; visibleUsers: Misskey.entities.UserLite[] };
const initialAudience: ChannelAudience = { visibility: $i.isSilenced && visibility.value === 'public' ? 'home' : visibility.value, localOnly: localOnly.value, visibleUsers: [...visibleUsers.value] };
let audienceBeforeChannel: ChannelAudience | undefined = targetChannel.value ? { ...initialAudience, visibleUsers: [...initialAudience.visibleUsers] } : undefined;
const publishReply = ref(props.initialNote?.replyId != null && props.initialNote.isPublishedReply === true);
// UI 的「仅在正文下讨论」与 publishReply 含义相反
const onlyDiscussUnderPost = computed({
	get: () => !publishReply.value,
	set: (v) => { publishReply.value = !v; },
});
const postRenoteId = computed(() => renoteTargetNote.value?.id ?? quoteId.value ?? undefined);

const serverDraftId = ref<string | null>(null);
const serverDraftContent = shallowRef<{ text: string | null; replyId: string | null } | null>(null);
const postFormActions = getPluginHandlers('post_form_action');

let textAutocomplete: Autocomplete | null = null;

const uploader = useUploader({
	multiple: true,
});
const commentAttachments = computed(() => props.commentMode || replyTargetNote.value != null || draftHasReply.value || editingNote?.replyId != null || props.initialNote?.replyId != null);
const originalFileIds = new Set(editingNote?.files?.map(file => file.id) ?? []);
const maxFiles = computed(() => commentAttachments.value ? COMMENT_FILE_LIMIT : 16);

function addUploadFiles(selected: File[]): void {
	if (fileSelectionDisabled.value) return;
	const available = Math.max(0, maxFiles.value - files.value.length - uploader.items.value.length);
	uploader.addFiles(selected.filter(file => !commentAttachments.value || file.type.startsWith('image/')).slice(0, available));
}

function attachDriveFiles(selected: Misskey.entities.DriveFile[], pendingUploads = uploader.items.value.length): void {
	const ids = new Set(files.value.map(file => file.id));
	const available = Math.max(0, maxFiles.value - files.value.length - pendingUploads);
	files.value.push(...selected.filter(file => {
		if (ids.has(file.id) || (commentAttachments.value && !file.type.startsWith('image/'))) return false;
		ids.add(file.id);
		return true;
	}).slice(0, available));
}

uploader.events.on('itemUploaded', ctx => {
	attachDriveFiles([ctx.item.uploaded!], uploader.items.value.length - 1);
	uploader.removeItem(ctx.item);
});

let draftWritesPaused = false;
let disposed = false;
const fileSelectionDisabled = computed(() => props.mock || disposed || menuCloseRequested.value || posting.value || posted.value || textAreaReadOnly.value || redPacketConfirming.value || pendingRedPacketPost.value != null || files.value.length + uploader.items.value.length >= maxFiles.value);
const draftSession = isEditing ? createDraftSession($i.id) : null;
let storedSessionId: string | null = null;
const independentDraftPrefix = `misskey:editDraft:${$i.id}:${editingNote?.id}:`;

function getRandomPlaceholder(): string {
	const xs = [
		i18n.ts._postForm._placeholders.a,
		i18n.ts._postForm._placeholders.b,
		i18n.ts._postForm._placeholders.c,
		i18n.ts._postForm._placeholders.d,
		i18n.ts._postForm._placeholders.e,
		i18n.ts._postForm._placeholders.f,
	];
	return xs[Math.floor(Math.random() * xs.length)];
}

const randomPlaceholder = getRandomPlaceholder();

const placeholder = computed((): string => {
	if (props.commentMode && props.inlineReply && replyTargetNote.value) {
		return i18n.tsx._article.replyPlaceholder({ user: userName(replyTargetNote.value.user) });
	} else if (props.commentMode) {
		return i18n.ts._article.commentPlaceholder;
	} else if (replyTargetNote.value) {
		return i18n.tsx._drafts.replyTo({ user: `@${userName(replyTargetNote.value.user)}` });
	} else if (renoteTargetNote.value) {
		return i18n.ts._postForm.quotePlaceholder;
	} else if (targetChannel.value && !canChooseChannel.value) {
		return i18n.ts._postForm.channelPlaceholder;
	} else {
		return randomPlaceholder;
	}
});

const submitText = computed((): string => {
	if (isEditing) return i18n.ts.save;
	return scheduledAt.value != null
		? i18n.ts.schedule
		: replyTargetNote.value
			? i18n.ts.reply
			: renoteTargetNote.value
				? i18n.ts.quote
				: i18n.ts._postForm.post;
});

const maximizeTitle = computed((): string => {
	return maximized.value ? i18n.ts.windowRestore : i18n.ts.windowMaximize;
});

function toggleMaximize() {
	maximized.value = !maximized.value;
}

const textLength = computed((): number => {
	return Array.from((getPostText() ?? '') + imeText.value).length;
});

const maxTextLength = computed((): number => {
	const replying = replyTargetNote.value != null || draftHasReply.value || editingNote?.replyId != null || props.initialNote?.replyId != null;
	const limit = replying ? Misskey.CONTENT_LIMITS.commentText : Misskey.CONTENT_LIMITS.noteText;
	return props.maxTextLength != null && props.maxTextLength > 0 ? Math.min(props.maxTextLength, limit) : limit;
});

function canSubmit(useServerDraft = false): boolean {
	const draft = useServerDraft ? serverDraftContent.value : null;
	const length = useServerDraft ? Array.from(text.value + imeText.value).length : textLength.value;
	const unchangedText = draft != null
		? text.value === (draft.text ?? '') && (replyTargetNote.value?.id ?? null) === draft.replyId
		: editingNote != null && getPostText() === (editingNote.text ?? null);
	// 旧评论可保留原有附件；超出新上限时不能替换或继续添加。
	const keepingOriginalFiles = commentAttachments.value && isEditing && files.value.every(file => originalFileIds.has(file.id)) && uploader.items.value.length === 0;
	const validFiles = files.value.length + uploader.items.value.length <= maxFiles.value || keepingOriginalFiles;
	const validFileTypes = !commentAttachments.value || (files.value.every(file => file.type.startsWith('image/') || originalFileIds.has(file.id)) && uploader.items.value.every(item => item.file.type.startsWith('image/')));
	return !props.mock && !posting.value && !redPacketConfirming.value && !posted.value && !uploader.uploading.value && (uploader.items.value.length === 0 || uploader.readyForUpload.value) &&
		(
			1 <= (isEditing ? ((getPostText() ?? '') + imeText.value).trim().length : textLength.value) ||
			1 <= files.value.length ||
			1 <= uploader.items.value.length ||
			poll.value != null ||
			redPacket.value != null ||
			editingNote?.redPacket != null ||
			renoteTargetNote.value != null ||
			quoteId.value != null
		) &&
		(length <= maxTextLength.value || (imeText.value === '' && unchangedText)) &&
		(!withHashtags.value || parseTopics(hashtags.value).length <= MAX_TOPICS) &&
		validFiles && validFileTypes &&
		!pollDialogOpen.value && (!poll.value || poll.value.choices.length >= 2) &&
		(!redPacket.value || redPacket.value.status === 'active' || pendingRedPacketPost.value != null);
}

const canPost = computed((): boolean => canSubmit());

// cannot save pure renote as draft
const canSaveAsServerDraft = computed((): boolean => {
	return !isEditing && !redPacket.value && canSubmit(true) && (textLength.value > 0 || files.value.length > 0 || poll.value != null);
});

const hashtags = ref(uniqueTopics(props.initialHashtags ?? []).map(tag => `#${tag}`).join(' '));
const withHashtags = ref(hashtags.value !== '');

function openTopics(event: MouseEvent) {
	if (posting.value || posted.value || !(event.currentTarget instanceof HTMLElement)) return;
	topicsEl.value?.open(event.currentTarget);
}

async function focusTopics() {
	await nextTick();
	if (disposed || !pageActive.value || !activated.value) return;
	(topicsButtonEl.value ?? textareaEl.value)?.focus();
}

function closeChannelPicker() {
	disposeChannelPicker?.();
	disposeChannelPicker = undefined;
	channelPickerOpen.value = false;
}

function chooseChannel(channel: Misskey.entities.Channel | null) {
	if (!canChooseChannel.value || posting.value || posted.value || channel?.isArchived) return;
	if (isEditing) {
		// 已发布帖子只更改归属，保留原有公开范围和联合设置。
		targetChannel.value = channel;
	} else if (channel) {
		if (!targetChannel.value) audienceBeforeChannel = { visibility: visibility.value, localOnly: localOnly.value, visibleUsers: [...visibleUsers.value] };
		targetChannel.value = channel;
		visibility.value = 'public';
		localOnly.value = true;
		visibleUsers.value = [];
	} else {
		targetChannel.value = null;
		if (audienceBeforeChannel) {
			visibility.value = audienceBeforeChannel.visibility;
			localOnly.value = audienceBeforeChannel.localOnly;
			visibleUsers.value = [...audienceBeforeChannel.visibleUsers];
		}
		audienceBeforeChannel = undefined;
	}
	closeChannelPicker();
	void nextTick(focus);
}

function openChannelPicker(event: MouseEvent) {
	if (!canChooseChannel.value || posting.value || posted.value || channelPickerOpen.value || !(event.currentTarget instanceof HTMLElement)) return;
	channelPickerOpen.value = true;
	const { dispose } = os.popup(defineAsyncComponent(() => import('@/components/MkChannelPicker.vue')), {
		anchorElement: event.currentTarget,
		selectedId: targetChannel.value?.id,
		selectedChannel: targetChannel.value,
		disabled: computed(() => posting.value || posted.value),
	}, {
		choose: channel => {
			if (channelPickerOpen.value) chooseChannel(channel);
		},
		closed: () => {
			closeChannelPicker();
			void nextTick(() => { if (!disposed && pageActive.value && activated.value) channelButtonEl.value?.focus({ preventScroll: true }); });
		},
	});
	disposeChannelPicker = dispose;
}

watch([posting, posted, canChooseChannel], () => {
	if (posting.value || posted.value || !canChooseChannel.value) closeChannelPicker();
});

const hasUnsavedEdit = computed(() => editSource != null && !matchesEditSource({
	text: getPostText(),
	fileIds: files.value.map(file => file.id),
	reactionAcceptance: reactionAcceptance.value,
	channelId: targetChannel.value?.id ?? null,
}));

function matchesEditSource(source: typeof editSource): boolean {
	return source != null && editSource != null &&
		source.text === editSource.text &&
		source.reactionAcceptance === editSource.reactionAcceptance &&
		(source.channelId ?? null) === editSource.channelId &&
		source.fileIds.length === editSource.fileIds.length &&
		source.fileIds.every((id, index) => id === editSource.fileIds[index]);
}

function getPostText(): string | null {
	// 拆分话题展示时保留未修改的原文。
	if (editingNote && text.value === editingText && (withHashtags.value ? hashtags.value : '') === editingHashtags) {
		return editingNote.text ?? null;
	}
	let result = text.value;
	if (withHashtags.value && hashtags.value.trim() !== '') {
		const tags = hashtags.value.trim().split(/\s+/).map(tag => tag.startsWith('#') ? tag : `#${tag}`).join(' ');
		// A code block's closing fence must stay at the end of its line.
		const separator = result.endsWith('```') && mfm.parse(result).at(-1)?.type === 'blockCode' ? '\n' : ' ';
		result += result === '' || result.endsWith('\n') ? tags : `${separator}${tags}`;
	}
	return (isEditing ? result.trim() === '' : result === '') ? null : result;
}

watch(text, () => {
	checkMissingMention();
}, { immediate: true });

watch(visibility, () => {
	checkMissingMention();
}, { immediate: true });

watch(visibleUsers, () => {
	checkMissingMention();
}, {
	deep: true,
});

if (!isEditing && props.mention) {
	text.value = props.mention.host ? `@${props.mention.username}@${toASCII(props.mention.host)}` : `@${props.mention.username}`;
	text.value += ' ';
}

if (!isEditing && $i.isSilenced && visibility.value === 'public') {
	visibility.value = 'home';
}

if (!isEditing && targetChannel.value) {
	visibility.value = 'public';
	localOnly.value = true; // TODO: チャンネルが連合するようになった折には消す
	visibleUsers.value = [];
}

// 公開以外へのリプライ時は元の公開範囲を引き継ぐ
if (!isEditing && replyTargetNote.value && ['home', 'followers', 'specified'].includes(replyTargetNote.value.visibility)) {
	if (replyTargetNote.value.visibility === 'home' && visibility.value === 'followers') {
		visibility.value = 'followers';
	} else if (['home', 'followers'].includes(replyTargetNote.value.visibility) && visibility.value === 'specified') {
		visibility.value = 'specified';
	} else {
		visibility.value = replyTargetNote.value.visibility;
	}

	if (visibility.value === 'specified') {
		if (replyTargetNote.value.visibleUserIds) {
			misskeyApi('users/show', {
				userIds: replyTargetNote.value.visibleUserIds.filter(uid => uid !== $i.id && uid !== replyTargetNote.value?.userId),
			}).then(users => {
				users.forEach(u => pushVisibleUser(u));
			});
		}

		if (replyTargetNote.value.userId !== $i.id) {
			pushVisibleUser(replyTargetNote.value.user);
		}
	}
}

if (!isEditing && props.specified) {
	visibility.value = 'specified';
	pushVisibleUser(props.specified);
}

function watchForDraft() {
	if (disposed || !draftSession) return;
	watch(text, () => saveDraft());
	watch(files, () => saveDraft(), { deep: true });
	watch(reactionAcceptance, () => saveDraft());
	watch(targetChannel, () => saveDraft());
	watch(withHashtags, () => saveDraft());
	watch(hashtags, () => saveDraft());
}

function checkMissingMention() {
	if (visibility.value === 'specified') {
		const ast = mfm.parse(text.value);

		for (const x of extractMentions(ast)) {
			if (!visibleUsers.value.some(u => (u.username === x.username) && ((u.host === x.host) || (x.host === host && u.host == null)))) {
				hasNotSpecifiedMentions.value = true;
				return;
			}
		}
	}
	hasNotSpecifiedMentions.value = false;
}

function addMissingMention() {
	if (isEditing) return;
	const ast = mfm.parse(text.value);

	for (const x of extractMentions(ast)) {
		if (!visibleUsers.value.some(u => (u.username === x.username) && (u.host === x.host))) {
			misskeyApi('users/show', { username: x.username, host: x.host }).then(user => {
				pushVisibleUser(user);
			});
		}
	}
}

function closeRedPacketDialog() {
	redPacketDialogOpen.value = false;
	disposeRedPacketDialog?.();
	disposeRedPacketDialog = undefined;
	redPacketSelection = undefined;
}

function toggleRedPacket() {
	if (isEditing || posting.value || posted.value || postAccount.value || pendingRedPacketPost.value || redPacketDialogOpen.value || !pageActive.value || !activated.value) return;
	if (redPacket.value) { void removeRedPacket(); return; }
	redPacketDialogOpen.value = true;
	const request = redPacketSelection = new AbortController();
	void os.popupAsyncWithDialog(import('@/components/MkRedPacketDialog.vue').then(module => module.default), { isOwnerActive: () => redPacketOwnerActive.value }, {
		created: packet => {
			if (!redPacketOwnerActive.value) return;
			redPacket.value = packet;
			localOnly.value = true;
			scheduledAt.value = null;
			saveDraft();
		},
		closed: closeRedPacketDialog,
	}, request.signal).then(({ dispose }) => {
		disposeRedPacketDialog = dispose;
		if (!redPacketDialogOpen.value) dispose();
	}, closeRedPacketDialog);
}

async function removeRedPacket(confirm = true): Promise<boolean> {
	if (!redPacket.value) return true;
	if (posting.value || redPacketConfirming.value) return false;
	redPacketConfirming.value = true;
	try {
		if (confirm) {
			const { canceled } = await os.confirm({ type: 'warning', text: i18n.ts._redPacket.cancelCreated });
			if (canceled) return false;
		}
		await misskeyApi('red-packets/cancel', { redPacketId: redPacket.value.id });
		redPacket.value = null;
		pendingRedPacketPost.value = null;
		deleteDraft();
		return true;
	} catch {
		os.toast(i18n.ts._redPacket.cancelFailed, 'error');
		return false;
	} finally { redPacketConfirming.value = false; }
}

function closePollDialog() {
	pollDialogOpen.value = false;
	disposePollDialog?.();
	disposePollDialog = undefined;
}

watch([pageActive, activated], ([active, mounted]) => {
	if (active && mounted) return;
	closeChannelPicker();
	closePollDialog();
	closeScheduleDialog();
	closeVisibilityPicker();
	activeEmojiPicker?.close();
	redPacketSelection?.abort();
	userSelection?.abort();
	driveSelection?.abort();
}, { flush: 'sync' });

watch([pageActive, activated], ([active, mounted]) => {
	if (active && mounted) {
		textAutocomplete?.attach();
	} else {
		textAutocomplete?.detach(false);
	}
}, { flush: 'post' });

function editPoll() {
	if (isEditing || posting.value || posted.value || pollDialogOpen.value || redPacketConfirming.value || pendingRedPacketPost.value) return;
	pollDialogOpen.value = true;
	const { dispose } = os.popup(MkPollEditorDialog, {
		poll: poll.value ? { ...poll.value, choices: [...poll.value.choices] } : null,
	}, {
		done: value => {
			if (!pollDialogOpen.value || posting.value || posted.value || redPacketConfirming.value || pendingRedPacketPost.value) return;
			poll.value = value ? { ...value, choices: [...value.choices] } : null;
		},
		closed: closePollDialog,
	});
	disposePollDialog = dispose;
}

function focus() {
	if (textareaEl.value && !disposed && pageActive.value && activated.value) {
		if (props.commentMode) commentInput.value?.focus();
		else textareaEl.value.focus({ preventScroll: true });
		textareaEl.value.setSelectionRange(textareaEl.value.value.length, textareaEl.value.value.length);
	}
}

function chooseAttachment(ev: MouseEvent) {
	if (fileSelectionDisabled.value) return;
	os.popupMenu([{
		text: i18n.ts.upload,
		icon: 'ti ti-upload',
		action: chooseFileFromPc,
	}, {
		text: i18n.ts.fromDrive,
		icon: navigationIcons.drive,
		action: chooseFileFromDrive,
	}], ev.currentTarget ?? ev.target, { closeRequested: fileSelectionDisabled });
}

function chooseFileFromPc() {
	if (fileSelectionDisabled.value) return;

	os.chooseFileFromPc({ multiple: maxFiles.value > 1, accept: commentAttachments.value ? 'image/*' : undefined }).then(files => {
		if (files.length === 0 || fileSelectionDisabled.value) return;
		addUploadFiles(files);
	});
}

async function chooseFileFromDrive() {
	if (fileSelectionDisabled.value) return;
	driveSelection?.abort();
	const request = driveSelection = new AbortController();
	try {
		const selected = await chooseDriveFile({ multiple: !commentAttachments.value, signal: request.signal });
		if (!request.signal.aborted && !fileSelectionDisabled.value) attachDriveFiles(selected);
	} catch {
		if (!request.signal.aborted) os.toast(i18n.ts.somethingHappened, 'error');
	} finally { if (driveSelection === request) driveSelection = undefined; }
}

function detachFile(id: Misskey.entities.DriveFile['id']) {
	if (posting.value || posted.value) return;
	files.value = files.value.filter(x => x.id !== id);
}

function updateFileSensitive(file: Misskey.entities.DriveFile, isSensitive: boolean) {
	if (props.mock) {
		emit('fileChangeSensitive', file.id, isSensitive);
	}
	files.value[files.value.findIndex(x => x.id === file.id)].isSensitive = isSensitive;
}

function updateFileName(file: Misskey.entities.DriveFile, name: Misskey.entities.DriveFile['name']) {
	files.value[files.value.findIndex(x => x.id === file.id)].name = name;
}

function closeVisibilityPicker() {
	visibilityPickerOpen = false;
	disposeVisibilityPicker?.();
	disposeVisibilityPicker = undefined;
}

function setVisibility(anchorElement: HTMLElement | null = visibilityButton.value) {
	if (isEditing || posting.value || posted.value || visibilityPickerOpen || !pageActive.value || !activated.value) return;
	if (targetChannel.value) {
		visibility.value = 'public';
		localOnly.value = true; // TODO: チャンネルが連合するようになった折には消す
		return;
	}

	visibilityPickerOpen = true;
	const { dispose } = os.popup(defineAsyncComponent(() => import('@/components/MkVisibilityPicker.vue')), {
		currentVisibility: visibility.value,
		isSilenced: $i.isSilenced,
		anchorElement,
		...(replyTargetNote.value ? { isReplyVisibilitySpecified: replyTargetNote.value.visibility === 'specified' } : {}),
	}, {
		changeVisibility: v => {
			if (!visibilityPickerOpen || !pageActive.value || !activated.value) return;
			visibility.value = v;
			if (prefer.s.rememberNoteVisibility) {
				store.set('visibility', visibility.value);
			}
		},
		closed: closeVisibilityPicker,
	});
	disposeVisibilityPicker = dispose;
}

async function toggleLocalOnly() {
	if (redPacket.value) return;
	if (isEditing) return;
	if (targetChannel.value) {
		visibility.value = 'public';
		localOnly.value = true; // TODO: チャンネルが連合するようになった折には消す
		return;
	}

	const neverShowInfo = miLocalStorage.getItem('neverShowLocalOnlyInfo');

	if (!localOnly.value && neverShowInfo !== 'true') {
		const confirm = await os.actions({
			type: 'question',
			title: i18n.ts.disableFederationConfirm,
			text: i18n.ts.disableFederationConfirmWarn,
			actions: [
				{
					value: 'yes' as const,
					text: i18n.ts.disableFederationOk,
					primary: true,
				},
				{
					value: 'neverShow' as const,
					text: `${i18n.ts.disableFederationOk} (${i18n.ts.neverShow})`,
					danger: true,
				},
				{
					value: 'no' as const,
					text: i18n.ts.cancel,
				},
			],
		});
		if (confirm.canceled) return;
		if (confirm.result === 'no') return;

		if (confirm.result === 'neverShow') {
			miLocalStorage.setItem('neverShowLocalOnlyInfo', 'true');
		}
	}

	localOnly.value = !localOnly.value;
	if (prefer.s.rememberNoteVisibility) {
		store.set('localOnly', localOnly.value);
	}
}

async function toggleReactionAcceptance() {
	if (posting.value || posted.value) return;
	const select = await os.select({
		title: i18n.ts.reactionAcceptance,
		items: [
			{ value: null, label: i18n.ts.all },
			{ value: 'likeOnlyForRemote' as const, label: i18n.ts.likeOnlyForRemote },
			{ value: 'nonSensitiveOnly' as const, label: i18n.ts.nonSensitiveOnly },
			{ value: 'nonSensitiveOnlyForLocalLikeOnlyForRemote' as const, label: i18n.ts.nonSensitiveOnlyForLocalLikeOnlyForRemote },
			{ value: 'likeOnly' as const, label: i18n.ts.likeOnly },
		],
		default: reactionAcceptance.value,
	});
	if (select.canceled) return;
	reactionAcceptance.value = select.result;
}

//#region その他の設定メニューpopup
function showOtherSettings() {
	if (posting.value || posted.value) return;
	let reactionAcceptanceIcon = 'ti ti-icons';
	let reactionAcceptanceCaption = '';

	switch (reactionAcceptance.value) {
		case 'likeOnly':
			reactionAcceptanceIcon = 'ti ti-heart _love';
			reactionAcceptanceCaption = i18n.ts.likeOnly;
			break;

		case 'likeOnlyForRemote':
			reactionAcceptanceIcon = 'ti ti-heart-plus';
			reactionAcceptanceCaption = i18n.ts.likeOnlyForRemote;
			break;

		case 'nonSensitiveOnly':
			reactionAcceptanceCaption = i18n.ts.nonSensitiveOnly;
			break;

		case 'nonSensitiveOnlyForLocalLikeOnlyForRemote':
			reactionAcceptanceCaption = i18n.ts.nonSensitiveOnlyForLocalLikeOnlyForRemote;
			break;

		default:
			reactionAcceptanceCaption = i18n.ts.all;
			break;
	}

	const menuItems: MenuItem[] = [];

	if (props.fixed || props.docked || mobileLayout.value) {
		if ((props.fixed || props.docked) && (targetChannel.value == null || canChooseChannel.value)) {
			menuItems.push({
				icon: visibility.value === 'public' ? 'ti ti-world'
					: visibility.value === 'home' ? 'ti ti-home'
						: visibility.value === 'followers' ? 'ti ti-lock'
							: 'ti ti-mail',
				text: i18n.ts.visibility,
				caption: i18n.ts._visibility[visibility.value],
				disabled: isEditing || targetChannel.value != null || redPacketConfirming.value || pendingRedPacketPost.value != null,
				action: () => {
					setVisibility(otherSettingsButton.value);
				},
			});
		}
		if (targetChannel.value == null && visibility.value !== 'specified' && redPacket.value == null && !editingNote?.redPacket) {
			menuItems.push({
				icon: localOnly.value ? 'ti ti-rocket-off' : 'ti ti-rocket',
				text: i18n.ts._visibility.disableFederation,
				caption: localOnly.value ? i18n.ts.on : i18n.ts.off,
				disabled: isEditing || redPacket.value != null,
				action: () => {
					void toggleLocalOnly();
				},
			});
		}
		if (props.canMaximize && !mobileLayout.value) {
			menuItems.push({
				icon: maximized.value ? 'ti ti-arrows-minimize' : 'ti ti-arrows-maximize',
				text: maximizeTitle.value,
				action: toggleMaximize,
			});
		}
		menuItems.push({ type: 'divider' });
	}

	if (replyTargetNote.value) {
		menuItems.push({
			type: 'switch',
			icon: 'ti ti-message-circle',
			text: i18n.ts._postForm.onlyDiscussUnderPost,
			caption: i18n.ts._postForm.onlyDiscussUnderPostDescription,
			ref: onlyDiscussUnderPost,
			disabled: computed(() => isEditing || posting.value || posted.value || redPacketConfirming.value || pendingRedPacketPost.value != null),
		}, { type: 'divider' });
	}

	menuItems.push({
		icon: reactionAcceptanceIcon,
		text: i18n.ts.reactionAcceptance,
		caption: reactionAcceptanceCaption,
		action: () => {
			toggleReactionAcceptance();
		},
	});

	if (!isEditing && redPacket.value == null) {
		menuItems.push({ type: 'divider' }, {
			type: 'button',
			text: i18n.ts._drafts.saveToDraft,
			icon: 'ti ti-cloud-upload',
			action: async () => {
				if (!canSaveAsServerDraft.value) {
					os.toast(i18n.ts._drafts.cannotCreateDraft, 'error');
					return;
				}
				// 失败提示由 apiWithDialog 处理
				saveServerDraft().then(() => {
					os.toast(i18n.ts.saved, 'success');
				}, () => {});
			},
		});
		if ($i.policies.scheduledNoteLimit > 0) {
			menuItems.push({
				icon: 'ti ti-calendar-time',
				text: i18n.ts.schedulePost + '...',
				action: () => {
					schedule();
				},
			});
		}
	}

	menuItems.push({ type: 'divider' }, {
		icon: 'ti ti-trash',
		text: i18n.ts.reset,
		danger: true,
		action: async () => {
			if (props.mock) return;
			const { canceled } = await os.confirm({
				type: 'question',
				text: i18n.ts.resetAreYouSure,
			});
			if (canceled) return;
			if (isEditing) {
				restoreEditingNote();
				uploader.reset();
			} else {
				if (!await removeRedPacket(false)) return;
				clear();
			}
		},
	});

	os.popupMenu(menuItems, otherSettingsButton.value, { closeRequested: menuCloseRequested });
}
//#endregion

function pushVisibleUser(user: Misskey.entities.UserLite) {
	if (!visibleUsers.value.some(u => u.username === user.username && u.host === user.host)) {
		visibleUsers.value.push(user);
	}
}

async function selectComposerUser(options: { localOnly?: boolean; includeSelf?: boolean } = {}) {
	if (!pageActive.value || !activated.value) return null;
	userSelection?.abort();
	const request = userSelection = new AbortController();
	try {
		return await os.selectUser({ ...options, signal: request.signal });
	} finally {
		if (userSelection === request) userSelection = undefined;
	}
}

async function addVisibleUser() {
	if (isEditing) return;
	const user = await selectComposerUser();
	if (user && pageActive.value && activated.value) {
		pushVisibleUser(user);

		if (!text.value.toLowerCase().includes(`@${user.username.toLowerCase()}`)) {
			text.value = `@${Misskey.acct.toString(user)} ${text.value}`;
		}
	}
}

function removeVisibleUser(id: string) {
	if (isEditing) return;
	visibleUsers.value = visibleUsers.value.filter(u => u.id !== id);
}

function clear() {
	if (!props.mock) draftSession?.release();
	draftWritesPaused = true;
	deleteDraft();
	closeChannelPicker();
	text.value = '';
	files.value = [];
	poll.value = null;
	redPacket.value = null;
	pendingRedPacketPost.value = null;
	quoteId.value = null;
	scheduledAt.value = null;
	// 常驻回复仍指向同一帖子，保留收件人，避免下一条私密评论遗漏参与者。
	if (replyTargetNote.value == null) visibleUsers.value = [];
	reactionAcceptance.value = store.s.reactionAcceptance;
	publishReply.value = false;
	postAccount.value = null;
	if (!isEditing && props.channel == null && replyTargetNote.value == null && renoteTargetNote.value == null) {
		targetChannel.value = null;
		audienceBeforeChannel = undefined;
	}
	// 可见范围与话题标签辅助输入也还原为新开表单时的默认值；
	// 回复/频道场景的可见范围受上下文约束（如回复仅关注者可见的帖子），保留不动
	if (replyTargetNote.value == null && targetChannel.value == null) {
		visibility.value = prefer.s.rememberNoteVisibility ? store.s.visibility : prefer.s.defaultNoteVisibility;
		localOnly.value = prefer.s.rememberNoteVisibility ? store.s.localOnly : prefer.s.defaultNoteLocalOnly;
	}
	withHashtags.value = false;
	hashtags.value = '';
	uploader.reset();
	// Pause edit draft writes until the cleared fields have settled.
	nextTick(() => {
		draftWritesPaused = false;
	});
}

function onKeydown(ev: KeyboardEvent) {
	if (ev.key === 'Escape' && !justEndedComposition.value && !ev.isComposing && dismissHelp()) {
		ev.preventDefault();
		ev.stopPropagation();
		return;
	}
	if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey) && canPost.value) post();

	// justEndedComposition.value is for Safari, which keyDown occurs after compositionend.
	// ev.isComposing is for another browsers.
	if (ev.key === 'Escape' && !justEndedComposition.value && !ev.isComposing) emit('esc');
}

function onKeyup(ev: KeyboardEvent) {
	justEndedComposition.value = false;
}

function onCompositionUpdate(ev: CompositionEvent) {
	imeText.value = ev.data;
}

function onCompositionEnd(ev: CompositionEvent) {
	imeText.value = '';
	justEndedComposition.value = true;
}

const pastedFileName = 'yyyy-MM-dd HH-mm-ss [{{number}}]';

async function onPaste(ev: ClipboardEvent) {
	if (props.mock || posting.value || posted.value) return;
	if (ev.clipboardData == null) return;
	if (textareaEl.value == null) return;

	let pastedFiles: File[] = [];
	for (const { item, i } of Array.from(ev.clipboardData.items, (data, x) => ({ item: data, i: x }))) {
		if (item.kind === 'file') {
			const file = item.getAsFile();
			if (!file) continue;
			if (commentAttachments.value && !file.type.startsWith('image/')) continue;
			const lio = file.name.lastIndexOf('.');
			const ext = lio >= 0 ? file.name.slice(lio) : '';
			const formattedName = `${formatTimeString(new Date(file.lastModified), pastedFileName).replace(/{{number}}/g, `${i + 1}`)}${ext}`;
			const renamedFile = new File([file], formattedName, { type: file.type });
			pastedFiles.push(renamedFile);
		}
	}
	if (pastedFiles.length > 0) {
		ev.preventDefault();
		addUploadFiles(pastedFiles);
		return;
	}

	const paste = ev.clipboardData.getData('text');

	if (!props.commentMode && !isEditing && !renoteTargetNote.value && !quoteId.value && paste.startsWith(url + '/notes/')) {
		ev.preventDefault();

		const { canceled } = await os.confirm({
			type: 'info',
			text: i18n.ts.quoteQuestion,
		});

		if (canceled) {
			insertTextAtCursor(textareaEl.value, paste);
			return;
		}

		quoteId.value = paste.substring(url.length).match(/^\/notes\/(.+?)\/?$/)?.[1] ?? null;
	}

	if (!commentAttachments.value && paste.length > 1000) {
		ev.preventDefault();

		const { canceled } = await os.confirm({
			type: 'info',
			text: i18n.ts.attachAsFileQuestion,
		});

		if (canceled) {
			insertTextAtCursor(textareaEl.value, paste);
			return;
		}

		const fileName = formatTimeString(new Date(), pastedFileName).replace(/{{number}}/g, '0');
		const file = new File([paste], `${fileName}.txt`, { type: 'text/plain' });
		addUploadFiles([file]);
	}
}

function onDragover(ev: DragEvent) {
	if (ev.dataTransfer == null) return;
	if (ev.dataTransfer.items[0] == null) return;

	const isFile = ev.dataTransfer.items[0].kind === 'file';
	if (isFile || checkDragDataType(ev, ['driveFiles'])) {
		ev.preventDefault();
		switch (ev.dataTransfer.effectAllowed) {
			case 'all':
			case 'uninitialized':
			case 'copy':
			case 'copyLink':
			case 'copyMove':
				ev.dataTransfer.dropEffect = 'copy';
				break;
			case 'linkMove':
			case 'move':
				ev.dataTransfer.dropEffect = 'move';
				break;
			default:
				ev.dataTransfer.dropEffect = 'none';
				break;
		}
	}
}

function onDrop(ev: DragEvent): void {
	if (posting.value || posted.value) return;

	// ファイルだったら
	if (ev.dataTransfer && ev.dataTransfer.files.length > 0) {
		ev.preventDefault();
		addUploadFiles(Array.from(ev.dataTransfer.files));
		return;
	}

	//#region ドライブのファイル
	{
		const droppedData = getDragData(ev, 'driveFiles');
		if (droppedData != null) {
			if (!fileSelectionDisabled.value) attachDriveFiles(droppedData);
			ev.preventDefault();
		}
	}
	//#endregion
}

type StoredEditDraft = {
	updatedAt: string;
	sessionId: string;
	editSource: typeof editSource;
	data: {
		text: string;
		files: Misskey.entities.DriveFile[];
		reactionAcceptance: typeof reactionAcceptance.value;
		channel?: typeof targetChannel.value;
		withHashtags?: boolean;
		hashtags?: string;
	};
};

function saveDraft() {
	if (disposed || !draftSession || props.instant || props.mock || posted.value || draftWritesPaused) return;

	try {
		const sessionId = draftSession.id;
		if (!hasUnsavedEdit.value) {
			deleteDraft();
			draftSession.release();
			return;
		}

		const draft: StoredEditDraft = {
			updatedAt: new Date().toISOString(),
			sessionId,
			editSource,
			data: {
				text: text.value,
				files: files.value,
				reactionAcceptance: reactionAcceptance.value,
				channel: targetChannel.value ?? null,
				withHashtags: withHashtags.value,
				hashtags: hashtags.value,
			},
		};

		localStorage.setItem(`${independentDraftPrefix}${sessionId}`, JSON.stringify(draft));
		storedSessionId = sessionId;
		draftSession.markPersisted();
	} catch {
		os.toast(i18n.ts._postForm.draftSaveFailed, 'error');
	}
}

function deleteDraft() {
	if (!isEditing) return;

	try {
		if (storedSessionId) localStorage.removeItem(`${independentDraftPrefix}${storedSessionId}`);
		storedSessionId = null;
	} catch {
		// Keep editing available when local draft storage is unavailable.
	}
}

const hasContent = computed(() => text.value !== '' || files.value.length > 0 || poll.value != null || redPacket.value != null ||
	quoteId.value != null || renoteTargetNote.value != null || hashtags.value.trim() !== '' || scheduledAt.value != null);

async function saveServerDraft(options: {
	isActuallyScheduled?: boolean;
} = {}) {
	if (isEditing || redPacket.value) return;
	const response = await os.apiWithDialog(serverDraftId.value == null ? 'notes/drafts/create' : 'notes/drafts/update', {
		...(serverDraftId.value == null ? {} : { draftId: serverDraftId.value }),
		text: text.value,
		visibility: visibility.value,
		localOnly: localOnly.value,
		hashtag: hashtags.value,
		fileIds: files.value.map(f => f.id),
		poll: poll.value,
		visibleUserIds: visibility.value === 'specified' ? visibleUsers.value.map(x => x.id) : [],
		renoteId: postRenoteId.value ?? null,
		replyId: replyTargetNote.value ? replyTargetNote.value.id : null,
		publishReply: publishReply.value,
		channelId: targetChannel.value ? targetChannel.value.id : null,
		reactionAcceptance: reactionAcceptance.value,
		scheduledAt: scheduledAt.value,
		isActuallyScheduled: options.isActuallyScheduled ?? false,
	});
	const draft = 'createdDraft' in response ? response.createdDraft : response.updatedDraft;
	if (serverDraftId.value === draft.id) serverDraftContent.value = { text: draft.text ?? null, replyId: draft.replyId ?? null };
	return response;
}

function isAnnoying(text: string): boolean {
	return text.includes('$[x2') ||
		text.includes('$[x3') ||
		text.includes('$[x4') ||
		text.includes('$[scale') ||
		text.includes('$[position');
}

async function uploadFiles() {
	await uploader.upload();

	for (const uploadedItem of uploader.items.value.filter(x => x.uploaded != null)) {
		attachDriveFiles([uploadedItem.uploaded!], uploader.items.value.length - 1);
		uploader.removeItem(uploadedItem);
	}
}

async function saveEdit() {
	if (!editingNote || props.mock || !canPost.value) return;
	posting.value = true;
	try {
		if (uploader.items.value.some(item => item.uploaded == null)) {
			await uploadFiles();
			if (uploader.items.value.some(item => item.uploaded == null)) return;
		}

		const updated = await os.apiWithDialog('notes/update', {
			noteId: editingNote.id,
			text: getPostText(),
			fileIds: files.value.map(file => file.id),
			reactionAcceptance: reactionAcceptance.value,
			...((targetChannel.value?.id ?? null) !== (editingNote.channelId ?? null) ? { channelId: targetChannel.value?.id ?? null } : {}),
			expected: editSource,
		});
		globalEvents.emit('noteEdited', updated.id, {
			text: updated.text,
			emojis: updated.emojis,
			tags: updated.tags ?? [],
			files: updated.files ?? [],
			fileIds: updated.fileIds ?? [],
			reactionAcceptance: updated.reactionAcceptance,
			channelId: updated.channelId ?? null,
			channel: updated.channel ?? null,
			visibility: updated.visibility,
			localOnly: updated.localOnly,
		});
		posted.value = true;
		draftSession?.release();
		deleteDraft();
		emit('posted');
	} catch {
		// 接口提示失败后保留编辑内容，方便重试。
		saveDraft();
	} finally {
		posting.value = false;
	}
}

async function post(ev?: PointerEvent) {
	if (!canPost.value) return;
	redPacketConfirming.value = redPacket.value != null;
	try { await submitPost(ev); } finally { redPacketConfirming.value = false; }
}

async function submitPost(ev?: PointerEvent) {
	if (ev != null) {
		const el = (ev.currentTarget ?? ev.target) as HTMLElement | null;

		if (el && prefer.s.animation) {
			const rect = el.getBoundingClientRect();
			const x = rect.left + (el.offsetWidth / 2);
			const y = rect.top + (el.offsetHeight / 2);
			const { dispose } = os.popup(MkRippleEffect, { x, y }, {
				end: () => dispose(),
			});
		}
	}

	if (isEditing) {
		await saveEdit();
		return;
	}

	if (scheduledAt.value != null) {
		if (uploader.items.value.some(x => x.uploaded == null)) {
			await uploadFiles();

			// アップロード失敗したものがあったら中止
			if (uploader.items.value.some(x => x.uploaded == null)) {
				return;
			}
		}

		await postAsScheduled();
		os.toast(i18n.ts._drafts.scheduleSet, 'success');
		clear();
		return;
	}

	if (props.mock) return;

	if (visibility.value === 'public' && targetChannel.value == null && text.value.trim() !== '' && isAnnoying(text.value)) {
		const { canceled, result } = await os.actions({
			type: 'warning',
			text: i18n.ts.thisPostMayBeAnnoying,
			actions: [{
				value: 'home',
				text: i18n.ts.thisPostMayBeAnnoyingHome,
				primary: true,
			}, {
				value: 'cancel',
				text: i18n.ts.thisPostMayBeAnnoyingCancel,
			}, {
				value: 'ignore',
				text: i18n.ts.thisPostMayBeAnnoyingIgnore,
			}],
		});

		if (canceled) return;
		if (result === 'cancel') return;
		if (result === 'home') {
			visibility.value = 'home';
		}
	}

	if (uploader.items.value.some(x => x.uploaded == null)) {
		await uploadFiles();

		// アップロード失敗したものがあったら中止
		if (uploader.items.value.some(x => x.uploaded == null)) {
			return;
		}
	}

	let postData: Misskey.entities.NotesCreateRequest = {
		text: getPostText(),
		fileIds: files.value.length > 0 ? files.value.map(f => f.id) : undefined,
		replyId: replyTargetNote.value ? replyTargetNote.value.id : undefined,
		publishReply: replyTargetNote.value ? publishReply.value : undefined,
		renoteId: postRenoteId.value,
		channelId: targetChannel.value ? targetChannel.value.id : undefined,
		poll: poll.value,
		localOnly: visibility.value === 'specified' ? false : localOnly.value,
		visibility: visibility.value,
		visibleUserIds: visibility.value === 'specified' ? visibleUsers.value.map(u => u.id) : undefined,
		reactionAcceptance: reactionAcceptance.value,
	};

	// plugin
	const notePostInterruptors = getPluginHandlers('note_post_interruptor');
	if (notePostInterruptors.length > 0) {
		for (const interruptor of notePostInterruptors) {
			try {
				postData = await interruptor.handler(deepClone(postData)) as typeof postData;
			} catch (err) {
				console.error(err);
			}
		}
	}

	if (redPacket.value) {
		if (postAccount.value) return;
		if (pendingRedPacketPost.value) {
			postData = deepClone(pendingRedPacketPost.value);
		} else {
			postData.redPacketId = redPacket.value.id;
			postData.localOnly = true;
			pendingRedPacketPost.value = deepClone(postData);
			saveDraft();
		}
	}

	let token: string | undefined = undefined;

	if (postAccount.value) {
		const storedAccounts = await getAccounts();
		const storedAccount = storedAccounts.find(x => x.id === postAccount.value?.id);
		if (storedAccount && storedAccount.token != null) {
			token = storedAccount.token;
		} else {
			os.toast(i18n.ts._postForm.accountTokenMissing, 'error');
			return;
		}
	}

	posting.value = true;
	misskeyApi('notes/create', postData, token).then((res) => {
		if (props.freezeAfterPosted) {
			posted.value = true;
		} else {
			clear();
		}

		globalEvents.emit('notePosted', res.createdNote);

		nextTick(() => {
			deleteDraft();
			emit('posted');
			if (postData.text && postData.text !== '') {
				const hashtags_ = mfm.parse(postData.text).map(x => x.type === 'hashtag' && x.props.hashtag).filter(x => x) as string[];
				const history = JSON.parse(miLocalStorage.getItem('hashtags') ?? '[]') as string[];
				miLocalStorage.setItem('hashtags', JSON.stringify(unique(hashtags_.concat(history))));
			}
			posting.value = false;
			postAccount.value = null;

			incNotesCount();
			if (notesCount === 1) {
				claimAchievement('notes1');
			}

			const text = postData.text ?? '';
			const lowerCase = text.toLowerCase();
			if ((lowerCase.includes('love') || lowerCase.includes('❤')) && lowerCase.includes('misskey')) {
				claimAchievement('iLoveMisskey');
			}
			if ([
				'https://youtu.be/Efrlqw8ytg4',
				'https://www.youtube.com/watch?v=Efrlqw8ytg4',
				'https://m.youtube.com/watch?v=Efrlqw8ytg4',

				'https://youtu.be/XVCwzwxdHuA',
				'https://www.youtube.com/watch?v=XVCwzwxdHuA',
				'https://m.youtube.com/watch?v=XVCwzwxdHuA',

				'https://open.spotify.com/track/3Cuj0mZrlLoXx9nydNi7RB',
				'https://open.spotify.com/track/7anfcaNPQWlWCwyCHmZqNy',
				'https://open.spotify.com/track/5Odr16TvEN4my22K9nbH7l',
				'https://open.spotify.com/album/5bOlxyl4igOrp2DwVQxBco',
			].some(url => text.includes(url))) {
				claimAchievement('brainDiver');
			}

			if (renoteTargetNote.value && (renoteTargetNote.value.userId === $i.id) && text.length > 0) {
				claimAchievement('selfQuote');
			}

			const date = new Date();
			const h = date.getHours();
			const m = date.getMinutes();
			const s = date.getSeconds();
			if (h >= 0 && h <= 3) {
				claimAchievement('postedAtLateNight');
			}
			if (m === 0 && s === 0) {
				claimAchievement('postedAt0min0sec');
			}

			if (serverDraftId.value != null) {
				misskeyApi('notes/drafts/delete', { draftId: serverDraftId.value });
			}
		});
	}).catch(err => {
		posting.value = false;
		if (redPacket.value && redPacketRequestRejected(err)) pendingRedPacketPost.value = null;
		saveDraft();
		if (!isAccountSessionErrorHandled(err)) {
			const message = isBlockedRelationError(err) ? i18n.ts.blockedRelation : [err?.message, err?.id].filter(value => typeof value === 'string' && value).join('\n') || i18n.ts.somethingHappened;
			os.toast(redPacket.value ? redPacketError(err) : message, 'error');
		}
	});
}

async function postAsScheduled() {
	if (props.mock) return;

	await saveServerDraft({
		isActuallyScheduled: true,
	});
}

function cancel() {
	emit('cancel');
}

async function insertEmoji(ev: PointerEvent) {
	textAreaReadOnly.value = true;
	const target = ev.currentTarget ?? ev.target;
	if (target == null) return;

	// emojiPickerはダイアログが閉じずにtextareaとやりとりするので、
	// focustrapをかけているとinsertTextAtCursorが効かない
	// そのため、投稿フォームのテキストに直接注入する
	// See: https://github.com/misskey-dev/misskey/pull/14282
	//      https://github.com/misskey-dev/misskey/issues/14274

	let pos = textareaEl.value?.selectionStart ?? 0;
	let posEnd = textareaEl.value?.selectionEnd ?? text.value.length;
	activeEmojiPicker = emojiPicker.show(
		target as HTMLElement,
		emoji => {
			if (disposed || menuCloseRequested.value) return;
			const textBefore = text.value.substring(0, pos);
			const textAfter = text.value.substring(posEnd);
			text.value = textBefore + emoji + textAfter;
			pos += emoji.length;
			posEnd = pos;
		},
		() => {
			activeEmojiPicker = undefined;
			textAreaReadOnly.value = false;
			nextTick(() => {
				if (textareaEl.value && !disposed && pageActive.value && activated.value) {
					textareaEl.value.focus({ preventScroll: true });
					textareaEl.value.setSelectionRange(pos, posEnd);
				}
			});
		},
	);
}

async function insertMfmFunction(ev: PointerEvent) {
	if (textareaEl.value == null || posting.value || posted.value || textAreaReadOnly.value || redPacketConfirming.value || pendingRedPacketPost.value != null || disposed || menuCloseRequested.value) return;
	let pos = textareaEl.value.selectionStart ?? 0;
	let posEnd = textareaEl.value.selectionEnd ?? text.value.length;
	const insert = (tag: string) => {
		if (disposed || menuCloseRequested.value || posting.value || posted.value || textAreaReadOnly.value || redPacketConfirming.value || pendingRedPacketPost.value != null) return;
		text.value = `${text.value.substring(0, pos)}$[${tag} ${text.value.substring(pos, posEnd)}]${text.value.substring(posEnd)}`;
		pos += tag.length + 3;
		posEnd = pos;
	};
	const restoreFocus = () => {
		nextTick(() => {
			if (textareaEl.value && !disposed && pageActive.value && activated.value) {
				textareaEl.value.focus({ preventScroll: true });
				textareaEl.value.setSelectionRange(pos, posEnd);
			}
		});
	};
	mfmFunctionPicker(ev.currentTarget ?? ev.target, insert, restoreFocus, menuCloseRequested);
}

function showActions(ev: PointerEvent) {
	os.popupMenu(postFormActions.map(action => ({
		text: action.title,
		action: () => {
			action.handler({
				text: text.value,
			}, (key, value) => {
				if (typeof key !== 'string' || typeof value !== 'string') return;
				if (key === 'text') { text.value = value; }
			});
		},
	})), ev.currentTarget ?? ev.target, { closeRequested: menuCloseRequested });
}

const postAccount = ref<Misskey.entities.UserDetailed | null>(null);

async function openAccountMenu(ev: PointerEvent) {
	if (props.mock || isEditing || redPacket.value) return;
	const anchor = ev.currentTarget instanceof HTMLElement ? ev.currentTarget : undefined;

	function showDraftsDialog(scheduled: boolean) {
		const { dispose } = os.popup(defineAsyncComponent(() => import('@/components/MkNoteDraftsDialog.vue')), {
			scheduled,
		}, {
			restore: async (draft: Misskey.entities.NoteDraft) => {
				if (posting.value || posted.value) return;
				if (props.channel && draft.channelId !== props.channel.id) {
					os.toast(i18n.ts._channelPicker.draftChannelMismatch, 'info');
					return;
				}
				closeChannelPicker();
				text.value = draft.text ?? '';
				visibility.value = draft.visibility;
				localOnly.value = draft.localOnly ?? false;
				files.value = draft.files ?? [];
				hashtags.value = draft.hashtag ?? '';
				withHashtags.value = (draft.hashtag ?? '').trim() !== '';
				if (draft.poll) {
					// 投票を一時的に空にしないと反映されないため
					poll.value = null;
					nextTick(() => {
						poll.value = {
							choices: draft.poll!.choices,
							multiple: draft.poll!.multiple,
							expiresAt: draft.poll!.expiresAt ? (new Date(draft.poll!.expiresAt)).getTime() : null,
							expiredAfter: null,
						};
					});
				}
				quoteId.value = draft.renoteId ?? null;
				renoteTargetNote.value = draft.renote;
				replyTargetNote.value = draft.reply;
				draftHasReply.value = draft.replyId != null;
				publishReply.value = draft.publishReply ?? false;
				reactionAcceptance.value = draft.reactionAcceptance;
				scheduledAt.value = draft.scheduledAt ?? null;
				targetChannel.value = props.channel ?? draft.channel ?? draft.reply?.channel ?? null;
				audienceBeforeChannel = targetChannel.value ? { ...initialAudience, visibleUsers: [...initialAudience.visibleUsers] } : undefined;
				if (targetChannel.value) {
					visibility.value = 'public';
					localOnly.value = true;
				}

				visibleUsers.value = [];
				serverDraftId.value = draft.id;
				serverDraftContent.value = { text: draft.text ?? null, replyId: draft.replyId ?? null };
				if (draft.visibleUserIds?.length) {
					const users = await misskeyApi('users/show', { userIds: draft.visibleUserIds });
					if (serverDraftId.value === draft.id) {
						if (targetChannel.value && audienceBeforeChannel) audienceBeforeChannel.visibleUsers = [...users];
						else visibleUsers.value = users;
					}
				}
			},
			cancel: () => {

			},
			closed: () => {
				dispose();
			},
		});
	}

	const items = await getAccountMenu({
		withExtraOperation: false,
		includeCurrentAccount: true,
		active: postAccount.value != null ? postAccount.value.id : $i.id,
		onChoose: (account) => {
			if (account.id === $i.id) {
				postAccount.value = null;
			} else {
				postAccount.value = account;
			}
		},
	});

	if (disposed || menuCloseRequested.value || !anchor?.isConnected) return;
	os.popupMenu([{
		type: 'button',
		text: i18n.ts._drafts.listDrafts,
		icon: 'ti ti-cloud',
		action: () => {
			showDraftsDialog(false);
		},
	}, {
		type: 'button',
		text: i18n.ts._drafts.listScheduledNotes,
		icon: 'ti ti-calendar-time',
		action: () => {
			showDraftsDialog(true);
		},
	}, { type: 'divider' }, ...items], anchor, { closeRequested: menuCloseRequested });
}

function showPerUploadItemMenu(item: UploaderItem, ev: PointerEvent) {
	const menu = uploader.getMenu(item);
	os.popupMenu(menu, ev.currentTarget ?? ev.target, { closeRequested: menuCloseRequested });
}

function showPerUploadItemMenuViaContextmenu(item: UploaderItem, ev: PointerEvent) {
	const menu = uploader.getMenu(item);
	os.contextMenu(menu, ev);
}

function closeScheduleDialog() {
	scheduleDialogOpen.value = false;
	disposeScheduleDialog?.();
	disposeScheduleDialog = undefined;
}

function schedule() {
	if (isEditing || redPacket.value || posting.value || posted.value || disposed || menuCloseRequested.value || scheduleDialogOpen.value) return;
	scheduleDialogOpen.value = true;
	const { dispose } = os.popup(defineAsyncComponent(() => import('@/components/MkPostScheduleDialog.vue')), {
		initialValue: scheduledAt.value ?? undefined,
	}, {
		done: timestamp => {
			if (!scheduleDialogOpen.value || disposed || menuCloseRequested.value || posting.value || posted.value || redPacket.value) return;
			scheduledAt.value = timestamp;
		},
		closed: closeScheduleDialog,
	});
	disposeScheduleDialog = dispose;
}

function cancelSchedule() {
	scheduledAt.value = null;
}

function showTour() {
	const steps: Parameters<typeof startTour>[0] = [];
	if (textareaEl.value != null) {
		steps.push({
			element: textareaEl.value,
			title: i18n.ts._postForm._howToUse.content_title,
			description: i18n.ts._postForm._howToUse.content_description,
		});
	}
	if (footerEl.value != null) {
		steps.push({
			element: footerEl.value,
			title: i18n.ts._postForm._howToUse.toolbar_title,
			description: i18n.ts._postForm._howToUse.toolbar_description,
		});
	}
	if (accountMenuEl.value != null) {
		steps.push({
			element: accountMenuEl.value,
			title: i18n.ts._postForm._howToUse.account_title,
			description: i18n.ts._postForm._howToUse.account_description,
		});
	}
	if (visibilityButton.value != null) {
		steps.push({
			element: visibilityButton.value,
			title: i18n.ts._postForm._howToUse.visibility_title,
			description: i18n.ts._postForm._howToUse.visibility_description,
		});
	}
	if (otherSettingsButton.value != null) {
		steps.push({
			element: otherSettingsButton.value,
			title: i18n.ts._postForm._howToUse.menu_title,
			description: i18n.ts._postForm._howToUse.menu_description,
		});
	}
	if (submitButtonEl.value != null) {
		steps.push({
			element: submitButtonEl.value,
			title: i18n.ts._postForm._howToUse.submit_title,
			description: i18n.ts._postForm._howToUse.submit_description,
		});
	}
	if (steps.length === 0) return;

	startTour(steps).then(() => {
		closeTip('postForm');
	});
}

function dismissHelp() {
	if (!props.docked || store.r.tips.value.postForm) return false;
	closeTip('postForm');
	return true;
}

function restoreEditingNote() {
	if (!editingNote) return;
	text.value = editingText;
	hashtags.value = editingHashtags;
	withHashtags.value = editingHashtags !== '';
	visibility.value = editingNote.visibility;
	localOnly.value = editingNote.localOnly ?? false;
	targetChannel.value = editingNote.channel ?? null;
	publishReply.value = editingNote.replyId != null && editingNote.isPublishedReply === true;
	files.value = deepClone(editingNote.files ?? []);
	poll.value = editingNote.poll ? {
		choices: editingNote.poll.choices.map(choice => choice.text),
		multiple: editingNote.poll.multiple,
		expiresAt: editingNote.poll.expiresAt ? new Date(editingNote.poll.expiresAt).getTime() : null,
		expiredAfter: null,
	} : null;
	quoteId.value = editingNote.renoteId ?? null;
	reactionAcceptance.value = editingNote.reactionAcceptance ?? null;
}

let stopSessionWatch: (() => void) | undefined;

function composerDraft(): PostComposerDraft {
	return {
		text: text.value, hashtags: hashtags.value, withHashtags: withHashtags.value,
		files: files.value, poll: poll.value, visibility: visibility.value, localOnly: localOnly.value, visibleUsers: visibleUsers.value,
		reactionAcceptance: reactionAcceptance.value, channel: targetChannel.value, reply: replyTargetNote.value, renote: renoteTargetNote.value,
		audienceBeforeChannel, draftHasReply: draftHasReply.value,
		quoteId: quoteId.value, publishReply: publishReply.value, scheduledAt: scheduledAt.value, redPacket: redPacket.value,
		pendingRedPacketPost: pendingRedPacketPost.value, postAccount: postAccount.value, serverDraftId: serverDraftId.value, serverDraftContent: serverDraftContent.value,
	};
}

function restoreComposerDraft(draft: PostComposerDraft) {
	text.value = draft.text;
	hashtags.value = draft.hashtags;
	withHashtags.value = draft.withHashtags;
	files.value = draft.files;
	poll.value = draft.poll;
	visibility.value = draft.visibility;
	localOnly.value = draft.localOnly;
	visibleUsers.value = draft.visibleUsers;
	reactionAcceptance.value = draft.reactionAcceptance;
	targetChannel.value = draft.channel;
	audienceBeforeChannel = draft.audienceBeforeChannel;
	draftHasReply.value = draft.draftHasReply;
	replyTargetNote.value = draft.reply;
	renoteTargetNote.value = draft.renote;
	quoteId.value = draft.quoteId;
	publishReply.value = draft.publishReply;
	scheduledAt.value = draft.scheduledAt;
	redPacket.value = draft.redPacket;
	pendingRedPacketPost.value = draft.pendingRedPacketPost;
	postAccount.value = draft.postAccount;
	serverDraftId.value = draft.serverDraftId;
	serverDraftContent.value = draft.serverDraftContent;
}

onMounted(() => {
	if (props.autofocus) {
		focus();

		nextTick(() => {
			focus();
		});
	}

	if (textareaEl.value) textAutocomplete = new Autocomplete(textareaEl.value, text);

	nextTick(async () => {
		if (disposed) return;
		if (props.docked && props.resumeDraft) {
			restoreComposerDraft(props.resumeDraft);
			watchForDraft();
			return;
		}
		if (editingNote) {
			restoreEditingNote();
			if (editingNote.visibleUserIds?.length) {
				misskeyApi('users/show', { userIds: editingNote.visibleUserIds }).then(users => {
					users.forEach(user => pushVisibleUser(user));
				});
			}
			const independentDrafts = Object.keys(localStorage).filter(key => key.startsWith(independentDraftPrefix)).flatMap(key => {
				try {
					const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as StoredEditDraft | null;
					if (saved?.editSource) saved.editSource.text = readLegacyPostText(saved.editSource);
					if (saved?.data) saved.data.text = readLegacyPostText(saved.data) ?? '';
					return [saved];
				} catch { return []; }
			});
			const draft = independentDrafts.filter((candidate): candidate is StoredEditDraft => candidate != null && matchesEditSource(candidate.editSource)).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
			// 仅恢复同一版本的草稿，避免覆盖更新后的帖子。
			if (!props.instant && !props.mock && draftSession && draft != null && matchesEditSource(draft.editSource)) {
				await draftSession.restore(draft.sessionId);
				if (disposed) return;
				if (draft.sessionId === draftSession.id) {
					storedSessionId = draft.sessionId;
					draftSession.markPersisted();
				}
				text.value = draft.data.text;
				files.value = deepClone((draft.data.files ?? []).filter(Boolean));
				reactionAcceptance.value = draft.data.reactionAcceptance;
				if (canChooseChannel.value && 'channel' in draft.data) targetChannel.value = draft.data.channel ?? null;
				withHashtags.value = draft.data.withHashtags ?? false;
				hashtags.value = draft.data.hashtags ?? '';
				saveDraft();
			}
			nextTick(() => watchForDraft());
			return;
		}

		// New composers start fresh; only explicitly supplied content is restored.
		if (props.initialNote) {
			const init = props.initialNote;
			text.value = init.text ? init.text : '';
			visibility.value = init.visibility;
			localOnly.value = init.localOnly ?? false;
			if (targetChannel.value) {
				visibility.value = 'public';
				localOnly.value = true;
			}
			publishReply.value = init.replyId != null && init.isPublishedReply === true;
			files.value = init.files ?? [];
			if (init.poll) {
				poll.value = {
					choices: init.poll.choices.map(x => x.text),
					multiple: init.poll.multiple,
					expiresAt: init.poll.expiresAt ? (new Date(init.poll.expiresAt)).getTime() : null,
					expiredAfter: null,
				};
			}
			if (init.visibleUserIds) {
				misskeyApi('users/show', { userIds: init.visibleUserIds }).then(users => {
					if (targetChannel.value && audienceBeforeChannel) audienceBeforeChannel.visibleUsers = [...users];
					else users.forEach(u => pushVisibleUser(u));
				});
			}
			quoteId.value = renoteTargetNote.value?.id ?? init.renoteId ?? null;
			reactionAcceptance.value = init.reactionAcceptance;
		}
	}).then(() => {
		if (disposed || !props.docked || props.mock) return;
		stopSessionWatch = watch(composerDraft, draft => {
			if (!disposed) emit('sessionChange', draft);
		}, { deep: true, immediate: true, flush: 'sync' });
	});
});

onBeforeUnmount(() => {
	stopSessionWatch?.();
	activated.value = false;
	disposed = true;
	closeVisibilityPicker();
	redPacketSelection?.abort();
	userSelection?.abort();
	driveSelection?.abort();
	closePollDialog();
	closeScheduleDialog();
	draftSession?.dispose();
	window.removeEventListener('beforeunload', onBeforeUnload);
	closeChannelPicker();
	uploader.abortAll();
	if (textAutocomplete) {
		textAutocomplete.detach();
	}
});

async function canClose(useHistory = true) {
	if (posted.value) return true;
	if (redPacketDialogOpen.value) return false;
	if (redPacketConfirming.value || posting.value) return false;
	if (isEditing && (posting.value || uploader.uploading.value)) return false;
	if (!uploader.allItemsUploaded.value) {
		const { canceled } = await os.confirm({
			type: 'question',
			useHistory,
			title: i18n.ts._postForm.closeConfirm,
			text: i18n.ts._postForm.quitInspiteOfThereAreUnuploadedFilesConfirm,
			okText: i18n.ts._postForm.continueClosing,
			cancelText: i18n.ts.continueEditing,
		});
		if (canceled) return false;
	}
	if (isEditing ? hasUnsavedEdit.value : hasContent.value) {
		const { canceled } = await os.confirm({
			type: 'question',
			useHistory,
			title: i18n.ts._postForm.closeConfirm,
			text: isEditing ? i18n.ts._postForm.closeEditConfirmDescription : i18n.ts._postForm.closeConfirmDescription,
			okText: i18n.ts._postForm.exitEditing,
			cancelText: i18n.ts.continueEditing,
		});
		if (canceled) return false;
	}

	if (!await removeRedPacket(false)) return false;
	return true;
}

function onBeforeUnload(event: BeforeUnloadEvent) {
	const hasUnpersistedInput = pollDialogOpen.value || scheduleDialogOpen.value || composing.value || imeText.value !== '';
	if (props.docked && props.sessionPersisted && !hasUnpersistedInput && !posting.value && !redPacketDialogOpen.value && !redPacketConfirming.value && uploader.allItemsUploaded.value) return;
	if (!activated.value || !props.docked && !pageActive.value || props.mock || posted.value || !hasUnpersistedInput && !redPacketDialogOpen.value && !(isEditing ? hasUnsavedEdit.value : hasContent.value) && uploader.allItemsUploaded.value) return;
	event.preventDefault();
	event.returnValue = '';
}

window.addEventListener('beforeunload', onBeforeUnload);

defineExpose({
	dismissHelp,
	busy: computed(() => posting.value || redPacketConfirming.value || redPacketDialogOpen.value),
	clear,
	focus,
	abortUploader: () => uploader.abortAll(),
	canClose,
});
</script>

<style lang="scss" module>
@use '../styles/toolbar-icon.scss';

.body, .channelField, .topicField { display: contents; }
.discard { padding: 8px; }
.onboarding {
	position: absolute;
	display: flex;
	flex-direction: column;
	z-index: 2;
	box-sizing: border-box;
	bottom: 4.2rem;
	right: 16px;
	width: 60%;
	max-height: 50%;
	overflow: auto;
	border-radius: max(20px, var(--MI-radius));
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	box-shadow: 0 3px 24px var(--MI_THEME-shadow);
	font-size: 1em;
	line-height: 1.6;
	text-align: start;
	p { margin: 0 0 16px; }
}
.onboardingContent { padding: 0 32px 32px; }
.onboardingClose { position: sticky; top: 0; align-self: flex-end; display: flex; align-items: center; gap: 4px; flex-shrink: 0; padding: 8px; border-radius: var(--MI-radius); background: var(--MI_THEME-panel); color: var(--MI_THEME-fgTransparentWeak); kbd { font: inherit; } }
.onboardingClose:hover { color: var(--MI_THEME-fg); }
.onboardingClose:focus-visible { outline: 2px solid var(--MI_THEME-focus); }
.topicPicker { display: inline-flex; align-items: center; gap: var(--MI-iconTextGap); padding: 8px; color: var(--MI_THEME-fgTransparentWeak); border-radius: var(--MI-radius); }

.root {
	// 外层统一承担四边留白，正文、话题和工具栏共用同一条边线。
	--MI-postForm-spacing: var(--MI-cardPadding);
	--MI-postForm-gap: 8px;
	--MI-postForm-metaGap: 12px;
	--MI-postForm-inputPadding: 12px;
	--MI-postForm-inputPaddingBlock: 10px;
	--MI-postForm-channelHeight: max(24px, calc((1em - 1px) * 1.25 + 6px));
	// 正文聚焦时只换边框颜色，不改变输入区尺寸。
	--MI-postForm-inputBorder: transparent;
	box-sizing: border-box;
	position: relative;
	display: flex;
	flex-direction: column;
	container-type: inline-size;
	padding: var(--MI-postForm-spacing);
	border-radius: var(--MI-cardRadius);

	&:has(.text:focus) {
		--MI-postForm-inputBorder: var(--MI-inputFocusBorder);
	}
}

// 最大化时让正文区吃掉剩余高度：操作栏是最后一个子元素，正文撑开后它自然钉在底部，
// 而且整块面板不出滚动条（超长正文由 textarea 自己内部滚动）
.rootMaximized {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
	overflow: clip;

	> .body > .textOuter {
		flex: 1;
		min-height: 0;

		.text {
			height: 100%;
			min-height: 0;
			max-height: none;
			overflow: auto;
			// content 会让高度随内容收缩，撑开的高度就保不住
			field-sizing: fixed;
		}
	}
}

//#region header
.header {
	z-index: 1000;
	flex-shrink: 0;
	min-height: 36px;
	display: flex;
	flex-wrap: nowrap;
	gap: 4px;
	margin-bottom: var(--MI-postForm-gap);
}

.headerLeft {
	display: flex;
	flex: 1;
	flex-wrap: nowrap;
	align-items: center;
	gap: 4px;
}

.accountButton { display: grid; place-items: center; flex-shrink: 0; border-radius: 8px; &:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; } }

.cancel {
	padding: 8px;
	color: var(--MI_THEME-fgTransparentWeak);
}

.avatar {
	display: block;
	width: 22px;
	height: 22px;
	margin: auto;
	object-fit: cover;
}

.headerRight {
	display: flex;
	min-height: 36px;
	font-size: 0.9em;
	flex-wrap: nowrap;
	align-items: center;
	margin-left: auto;
	gap: 4px;
	overflow: clip;
}

.submit {
	// 填满操作栏高度，让按钮到提示条的可见留白也等于共用间距。
	display: flex;
	align-self: stretch;
	margin: 0 0 0 4px;

	&:focus-visible {
		outline: none;

		> .submitInner {
			outline: 2px solid var(--MI_THEME-fgOnAccent);
			outline-offset: -4px;
		}
	}

	&:disabled {
		opacity: 0.7;
	}

	&.posting {
		cursor: wait;
	}

	&:not(:disabled):hover {
		> .submitInner {
			background: linear-gradient(90deg, hsl(from var(--MI_THEME-accent) h s calc(l + 5)), hsl(from var(--MI_THEME-accent) h s calc(l + 5)));
		}
	}

	&:not(:disabled):active {
		> .submitInner {
			background: linear-gradient(90deg, hsl(from var(--MI_THEME-accent) h s calc(l + 5)), hsl(from var(--MI_THEME-accent) h s calc(l + 5)));
		}
	}
}

.submitInner {
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 0 12px;
	line-height: 34px;
	border-radius: 6px;
	min-width: 90px;
	box-sizing: border-box;
	color: var(--MI_THEME-fgOnAccent);
	background: linear-gradient(90deg, var(--MI_THEME-buttonGradateA), var(--MI_THEME-buttonGradateB));
}

.headerRightItem {
	margin: 0;
	padding: 8px;
	border-radius: 6px;
	color: var(--MI_THEME-fgTransparentWeak);

	&:hover {
		color: var(--MI_THEME-accent);
	}

	&:disabled {
		background: none;
	}

	&.danger {
		color: var(--MI_THEME-error);
	}
}

.headerRightButtonText {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
}

.visibilityIcon {
	flex-shrink: 0;
	pointer-events: none;
}

.visibility {
	display: inline-flex;
	align-items: center;
	gap: var(--MI-iconTextGap);
	overflow: clip;
	text-overflow: ellipsis;
	white-space: nowrap;
	max-width: 210px;

}
//#endregion

.targetNote {
	padding: 0 0 12px;
}

.existingPoll {
	margin: 0 0 12px;
}

.pollAttachment {
	display: flex;
	align-items: center;
	margin-bottom: 12px;
	background: var(--MI_THEME-panel);
	border: var(--MI-divider);
	border-radius: var(--MI-radius);
}

.pollSummary {
	display: flex;
	align-items: center;
	flex: 1;
	flex-wrap: wrap;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
	padding: 12px;
	text-align: start;
	border-radius: inherit;

	&:focus-visible {
		outline: solid 2px var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

.pollTitle {
	display: inline-flex;
	align-items: center;
	gap: var(--MI-iconTextGap);
}

.pollDetails {
	flex: 1;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 0.9em;
}

.pollRemove {
	flex-shrink: 0;
	padding: 12px;
}

.redPacketAttachment {
	position: relative;
	padding: 0;
}

.redPacketRemove {
	position: absolute;
	top: 8px;
	right: 8px;
	display: grid;
	place-items: center;
	width: 28px;
	height: 28px;
	border-radius: 50%;
	color: var(--MI_THEME-fg);
	background: var(--MI_THEME-panel);

	&:hover:not(:disabled) {
		background: var(--MI_THEME-buttonHoverBg);
	}

	&:disabled {
		opacity: .5;
	}
}

.withQuote {
	margin: 0 0 8px 0;
	color: var(--MI_THEME-accent);
}

.toSpecified {
	padding: 6px 0;
	margin-bottom: 8px;
	overflow: auto;
	white-space: nowrap;
}

.visibleUsers {
	display: inline;
	top: -1px;
	font-size: 14px;
}

.visibleUser {
	margin-right: 14px;
	padding: 8px 0 8px 8px;
	border-radius: 8px;
	background: light-dark(rgba(0, 0, 0, 0.1), rgba(255, 255, 255, 0.1));
}

// 提示条上方的间距来自 header 的 margin-bottom（也就是 --MI-postForm-gap），
// 所以下方必须取同一个变量，否则同一条提示的上下留白会不对称
.hasNotSpecifiedMentions {
	margin: 0 0 var(--MI-postForm-gap);
}

.scheduledAt {
	margin: 0 0 var(--MI-postForm-gap);
}

.root .showHowToUse {
	margin: 0 0 var(--MI-postForm-gap);
	padding: 4px var(--MI-postForm-inputPadding);
	border-radius: var(--MI-cardRadius);
}

.textOuter .text {
	display: block;
	box-sizing: border-box;
	padding: var(--MI-postForm-inputPaddingBlock, 6px) var(--MI-postForm-inputPadding);
	margin: 0;
	width: 100%;
	font-size: 1em;
	line-height: inherit;
	border: none;
	border-radius: 0;
	background: transparent;
	color: var(--MI_THEME-fg);
	font-family: inherit;

		&:focus {
			outline: none;
		}

		&:disabled {
			opacity: 0.5;
		}
	}

.textOuter {
	isolation: isolate;

	// Keep the surface behind the input and its emoji overlay.
	&::before {
		content: "";
		position: absolute;
		z-index: -1;
		inset: 0;
		// 透明边框常驻，聚焦时只换颜色，避免出现 1px 的位移
		border: solid 1px var(--MI-postForm-inputBorder);
		border-radius: var(--MI-cardRadius);
		background: var(--MI-inputFill);
		pointer-events: none;
	}
}

.textOuter:focus-within::before {
	border-color: var(--MI-inputFocusBorder);
}

.textOuter {
	--MI-postForm-footerHeight: 0px;
	width: 100%;
	position: relative;
	display: flex;
	flex: 1 1 auto;
	min-height: 100px;
	flex-direction: column;

	&:has(.channelChip, .topics) {
		// 预留频道按钮和正文之间的间距，避免遮住最后一行。
		--MI-postForm-footerHeight: calc(var(--MI-postForm-channelHeight) + var(--MI-postForm-metaGap));
	}

}

.textOuter .text {
	flex: 1 1 auto;
	max-width: 100%;
	min-width: 100%;
	width: 100%;
	min-height: calc(100px + var(--MI-postForm-footerHeight));
	padding-bottom: calc(var(--MI-postForm-inputPaddingBlock) + var(--MI-postForm-footerHeight));
	max-height: none;
	resize: none;
	field-sizing: content;
}

.withInitialRows:not(.rootMaximized):not(.docked) > .body > .textOuter {
	min-height: 0;

	.text {
		// 行数随实际字体计算，并计入正文内边距和频道预留空间。
		min-height: calc(var(--MI-postForm-initialRows) * 1lh + var(--MI-postForm-inputPaddingBlock) * 2 + var(--MI-postForm-footerHeight));
	}
}

// 频道内没有频道选择浮层，仍预留同等底部空间，避免输入区比时间线矮一截。
.withInitialRows.withChannel:not(.rootMaximized):not(.docked) > .body > .textOuter {
	--MI-postForm-footerHeight: calc(var(--MI-postForm-channelHeight) + var(--MI-postForm-metaGap));
}

.channelRow {
	position: absolute;
	left: 0;
	right: calc(var(--MI-postForm-inputPadding) + 68px);
	bottom: 0;
	display: flex;
	align-items: center;
	flex-shrink: 0;
	gap: 12px;
	box-sizing: border-box;
	min-width: 0;
	height: calc(var(--MI-postForm-channelHeight) + var(--MI-postForm-inputPaddingBlock));
	padding: 0 0 var(--MI-postForm-inputPaddingBlock) var(--MI-postForm-inputPadding);
	pointer-events: none;
}

.textOuter :global(._inputCounter) {
	bottom: calc(var(--MI-postForm-inputPaddingBlock) + (var(--MI-postForm-channelHeight) - 18px) / 2);
}

button.channelChip {
	pointer-events: auto;

	&:is(:hover, :focus-visible, [aria-expanded="true"]):not(:disabled) {
		background: var(--MI_THEME-buttonHoverBg);
	}
}

.channelChip {
	display: inline-flex;
	align-items: center;
	gap: var(--MI-iconTextGap);
	box-sizing: border-box;
	flex: 0 1 auto;
	min-width: 52px;
	min-height: var(--MI-postForm-channelHeight);
	max-width: 55%;
	padding: 3px 8px;
	line-height: 1.25;
	border-radius: 999px;
	font-size: calc(1em - 1px);
	color: var(--MI_THEME-fgTransparentWeak);
	background: var(--MI_THEME-panel);
	pointer-events: auto;

	> i {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 1em;
		height: 1em;
		line-height: 1;
	}
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
	&:disabled { opacity: .5; }
}

.channelName {
	flex: 0 1 auto;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.channelSelected {
	gap: var(--MI-userIdentityGap);
	padding: 2px 6px;
}

.channelLabel {
	display: inline-flex;
	align-items: center;
	gap: var(--MI-iconTextGap);
	flex: 1;
	min-width: 0;
	color: inherit;
	> i { flex-shrink: 0; font-size: 12px; }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
	&:disabled { opacity: .5; }
}

.channelRemove {
	display: grid;
	place-items: center;
	flex-shrink: 0;
	width: 20px;
	height: 20px;
	color: inherit;
	> i { font-size: 12px; }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
	&:disabled { opacity: .4; }
}

.channelArrow {
	transform: rotate(0);
}

.channelArrowOpen {
	transform: rotate(90deg);
}

.channelArrowAnimated {
	transition: transform .15s ease;

	@media (prefers-reduced-motion: reduce) {
		transition: none;
	}
}

.topics {
	flex: 0 1 auto;
	min-width: 0;
	max-width: 100%;
	max-height: var(--MI-postForm-channelHeight);
	flex-wrap: nowrap;
	flex-shrink: 1;
	overflow-x: auto;
	overflow-y: hidden;
	scrollbar-width: none;
	pointer-events: auto;
}

.root .attaches {
	padding: var(--MI-postForm-gap) 0 0;
}

.uploads {
	margin-top: var(--MI-postForm-gap);
}

.footer {
	display: flex;
	flex-shrink: 0;
	margin-top: var(--MI-postForm-gap);
	padding: 0;
	font-size: 1em;
}

.footerLeft {
	flex: 1;
	min-width: 0;
	display: grid;
	grid-auto-flow: row;
	grid-template-columns: repeat(auto-fill, minmax(min(36px, 100%), 1fr));
	grid-auto-rows: 36px;
}

.footerRight {
	flex: 0 0 36px;
	margin-left: auto;
	display: grid;
	grid-auto-flow: row;
	grid-template-columns: 36px;
	grid-auto-rows: 36px;
	direction: rtl;
}

.footerButton {
	@include toolbar-icon.hover;

	display: inline-block;
	padding: 0;
	margin: 0;
	font-size: 1em;
	width: auto;
	height: 100%;
	border-radius: 6px;
	color: var(--MI_THEME-fgTransparentWeak);

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }

	&.footerButtonActive {
		color: var(--MI_THEME-accent);
	}
}

.footerAvatar {
	display: block;
	width: 24px;
	height: 24px;
	margin: auto;
	border-radius: 100%;
	object-fit: cover;
}

@container (max-width: 500px) {
	.headerRight {
		font-size: .9em;
	}

	.headerRightButtonText {
		display: none;
	}

	.visibility {
		overflow: initial;
		padding: 0;
	}

	.visibilityIcon {
		display: block;
		padding: 8px;
		pointer-events: auto;
	}

}

@container (max-width: 350px) {
	.footer {
		font-size: 0.9em;
	}

	.cancel,
	.headerRightItem,
	.visibilityIcon {
		padding: 6px;
	}

	.visibility {
		padding: 0;
	}

	.submitInner {
		min-width: 72px;
	}

	.headerRight {
		gap: 0;
	}

}

@container (max-width: 260px) {
	.header {
		flex-wrap: wrap;
	}
}

// 嵌在页面里的发帖框：发布按钮放在操作栏最右，表情按钮左侧紧挨
.fixedMode {
	.footer {
		align-items: center;
	}

	.footerRight {
		display: flex;
		flex: 0 0 auto;
		align-items: center;
		gap: 4px;
		direction: ltr;

		> .footerButton {
			width: 36px;
			height: 36px;
		}
	}

	.submit {
		margin: 0;
	}
}

.rootMobile {
	--MI-postForm-spacing: 16px;

	&:not(.fixedMode) {
		padding-top: 0;
	}

	.header {
		align-items: center;
		min-height: var(--MI-mobileHeaderHeight);
		margin-inline: calc(-1 * var(--MI-postForm-spacing));
		padding: 0 8px;
		border-bottom: var(--MI-divider);
	}
	.headerLeft { min-width: 0; }
	.headerRight { min-height: var(--MI-mobileTouchTarget); overflow: visible; font-size: 14px; }
	.cancel, .accountButton, .headerRightItem {
		display: grid;
		place-items: center;
		flex: 0 0 var(--MI-mobileTouchTarget);
		width: var(--MI-mobileTouchTarget);
		height: var(--MI-mobileTouchTarget);
		padding: 0;
	}
	.avatar { width: 28px; height: 28px; }
	.headerRightButtonText { display: none; }
	.submit { align-self: center; height: var(--MI-mobileTouchTarget); }
	.submitInner { align-self: center; min-width: 64px; line-height: 36px; }
	.footer { border-top: var(--MI-divider); }
	.footerLeft { display: flex; overflow-x: auto; scrollbar-width: none; }
	.footerRight { display: flex; flex: 0 0 auto; direction: ltr; }
	.footerButton {
		display: grid;
		place-items: center;
		flex: 0 0 var(--MI-mobileTouchTarget);
		width: var(--MI-mobileTouchTarget);
		height: var(--MI-mobileTouchTarget);
	}
}

.docked {
	--MI-postForm-spacing: 16px;
	--MI-postForm-inputPadding: 16px;
	min-height: 0;
	height: 100%;
	padding: 0;
	border-radius: 0;
	overflow: visible;

	> .body { display: flex; flex: 1; flex-direction: column; min-height: 0; padding-inline: var(--MI-postForm-spacing); overflow: auto; overscroll-behavior: contain; }
	> .body > * { flex-shrink: 0; }
	// Full-width editor rows own their inset; other rows inherit the body's inset once.
	> .body > .textOuter { width: calc(100% + 2 * var(--MI-postForm-spacing)); margin-inline: calc(-1 * var(--MI-postForm-spacing)); }
	> .body > .textOuter { flex: 1 0 auto; min-height: min-content; }
	.textOuter { --MI-postForm-footerHeight: 0px; }
	.textOuter::before { background: transparent; border: 0; border-radius: 0; }
	> .body > .textOuter .text { min-height: calc(1lh + 16px); height: auto; field-sizing: fixed; overflow: auto; padding: 8px 16px; padding-inline-end: calc(9ch + 32px); font-size: 1.14em; line-height: 1.5; }
	.channelRow { position: static; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: stretch; gap: 0; height: auto; min-height: 48px; padding: 0; border-bottom: var(--MI-divider); font-size: 1.14em; pointer-events: auto; }
	.channelField, .topicField { display: flex; align-items: center; min-width: 0; }
	.channelField { border-right: var(--MI-divider); }
	.channelChip { flex: 1; min-width: 0; max-width: 100%; min-height: 48px; padding: 12px 16px; border-radius: 0; background: transparent; color: var(--MI_THEME-fgTransparentWeak); font-size: 1em; }
	button.channelChip:is(:hover, :focus-visible, [aria-expanded="true"]):not(:disabled) { background: transparent; }
	.channelName { flex: 1; text-align: start; }
	.channelArrow { margin-left: auto; transform: rotate(90deg); }
	.channelArrowOpen { transform: rotate(-90deg); }
	.channelLabel { align-self: stretch; font-weight: 600; }
	.topicField { position: relative; flex-wrap: wrap; }
	.topicPicker { display: flex; flex: 1 0 100%; align-self: stretch; min-width: 0; min-height: 48px; padding: 12px 16px; border-radius: 0; text-align: start; }
	.topicPicker > span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.topicPicker:focus-visible, .discard:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
	.topics { max-width: 100%; margin: 0 16px 8px; }
	.textOuter :global(._inputCounter) { bottom: 8px; right: 16px; }
	.textOuter > div { min-height: 0; }
	> .footer { position: relative; gap: 8px; min-height: 40px; margin: 0; padding: 8px 16px max(8px, env(safe-area-inset-bottom)); border-top: var(--MI-divider); align-items: center; }
	.footerLeft { display: flex; align-items: center; overflow-x: auto; scrollbar-width: none; }
	.footerRight { display: flex; align-items: center; flex: 0 0 auto; gap: 4px; direction: ltr; }
	.footerButton { flex: 0 0 32px; height: 36px; }
	.footerAvatar { width: 22px; height: 22px; }
	.submit { align-self: center; height: 40px; margin: 0; }
	.submitInner { min-width: 80px; padding: 0 14px; border-radius: 999px; line-height: 40px; background: var(--MI_THEME-accent); }
	.discard { order: 1; white-space: nowrap; }
	.submit { order: 2; }
	&.rootMobile { padding-top: 0; }
	&.rootMobile .footer { flex-wrap: wrap; padding: 0; gap: 0; }
	&.rootMobile .footerLeft { flex: 1 0 100%; box-sizing: border-box; padding: 0 8px; }
	&.rootMobile .footerButton { flex-basis: 36px; height: 44px; }
	&.rootMobile .footerRight { flex: 1 0 100%; justify-content: flex-end; gap: 4px; box-sizing: border-box; padding: 4px 8px max(8px, env(safe-area-inset-bottom)); border-top: var(--MI-divider); }
	&.rootMobile .channelRow { grid-template-columns: minmax(0, 1fr) auto; }
	&.rootMobile .topicField { flex-wrap: nowrap; }
	&.rootMobile .topicPicker { flex: 0 0 auto; gap: 8px; }
	&.rootMobile .topicPicker > span { display: none; }
	&.rootMobile .topicPicker > i:last-child { display: none; }
	&.rootMobile .topics { max-width: 140px; margin: 0 8px 0 0; }
	&.rootMobile .onboarding { bottom: calc(108px + env(safe-area-inset-bottom)); right: 12px; width: calc(100% - 24px); max-height: min(50%, calc(100% - 120px - env(safe-area-inset-bottom))); }
	&.rootMobile .onboardingContent { padding: 0 20px 20px; }
	&.rootMobile .discard { padding-inline: 6px; font-size: .9em; }
	&.rootMobile .submitInner { min-width: 64px; padding-inline: 12px; background: transparent; color: var(--MI_THEME-accent); font-weight: 700; }
	&.rootMobile .submit:not(:disabled):hover > .submitInner { background: var(--MI_THEME-accentedBg); }
}
</style>
