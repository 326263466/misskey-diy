<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_adminTableContainer" :role="ariaLabel ? 'region' : undefined" :aria-label="ariaLabel" :tabindex="ariaLabel ? 0 : undefined">
	<table class="_adminTable" :class="tableClass" :aria-label="ariaLabel">
		<slot name="colgroup"></slot>
		<thead>
			<tr>
				<th v-for="(column, index) in columns" :key="index" scope="col" :class="column.labelClassName" :title="column.title">{{ column.label }}</th>
			</tr>
		</thead>
		<tbody v-if="empty">
			<tr><td :colspan="columns.length" class="_adminTableEmpty"><slot name="empty"><MkResult type="empty"/></slot></td></tr>
		</tbody>
		<slot v-else name="body"><tbody><slot></slot></tbody></slot>
	</table>
</div>
</template>

<script lang="ts" setup>
defineProps<{
	columns: ReadonlyArray<{ label: string; labelClassName?: string; title?: string }>;
	ariaLabel?: string;
	tableClass?: string;
	empty?: boolean;
}>();
</script>
