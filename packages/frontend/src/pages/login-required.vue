<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBody">
	<div class="_panel _panelPadding _gaps" :class="$style.form">
		<h1>{{ i18n.ts.login }}</h1>
		<MkSignin autoSet/>
		<MkButton @click="signup">{{ i18n.ts.signup }}</MkButton>
		<MkInfo v-if="instance.disableRegistration">{{ i18n.ts.invitationRequiredToRegister }}</MkInfo>
		<div class="_links"><MkA to="/about">{{ i18n.ts.instanceInfo }}</MkA><MkA to="/contact">{{ i18n.ts.contact }}</MkA></div>
	</div>
</div>
</template>

<script lang="ts" setup>
import MkSignin from '@/components/MkSignin.vue';
import MkButton from '@/components/MkButton.vue';
import MkInfo from '@/components/MkInfo.vue';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';
import { definePage } from '@/page.js';
import * as os from '@/os.js';

async function signup() {
	const { dispose } = await os.popupAsyncWithDialog(import('@/components/MkSignupDialog.vue').then(module => module.default), {
		autoSet: true,
	}, { closed: () => dispose() });
}

definePage(() => ({ title: i18n.ts.login, icon: 'ti ti-login' }));
</script>

<style lang="scss" module>
.form { width: min(100%, 420px); box-sizing: border-box; margin-inline: auto; }
</style>
