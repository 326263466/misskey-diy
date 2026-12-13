/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as Misskey from 'misskey-js';
import type { Component, ComputedRef, Ref, MaybeRef } from 'vue';
import type { ComponentProps as CP } from 'vue-component-type-helpers';
import type { OptionValue } from '@/types/option-value.js';
import type { StatusIconStatus } from '@/utility/status-icons.js';

type ComponentProps<T extends Component> = { [K in keyof CP<T>]: MaybeRef<CP<T>[K]> };

type Text = string | ComputedRef<string>;

export type MenuAction = (ev: PointerEvent) => void;

export interface MenuButton {
	type?: 'button';
	text: Text;
	caption?: Text | null | undefined | ComputedRef<null | undefined>;
	icon?: string;
	indicate?: boolean;
	danger?: boolean;
	active?: boolean | ComputedRef<boolean>;
	actionOnActive?: boolean;
	avatar?: Misskey.entities.User;
	action: MenuAction;
}

interface MenuBase {
	type: string;
}

interface TextMenuBase extends MenuBase {
	text: Text;
	caption?: Text | null | undefined | ComputedRef<null | undefined>;
	icon?: string;
}

export interface MenuDivider extends MenuBase {
	type: 'divider';
}

export interface MenuLabel extends MenuBase {
	type: 'label';
	text: Text;
	caption?: Text | null | undefined | ComputedRef<null | undefined>;
}

export interface MenuLink extends TextMenuBase {
	type: 'link';
	to: string;
	active?: boolean | ComputedRef<boolean>;
	danger?: boolean;
	indicate?: boolean;
	avatar?: Misskey.entities.User;
}

export interface MenuA extends TextMenuBase {
	type: 'a';
	href: string;
	active?: boolean | ComputedRef<boolean>;
	danger?: boolean;
	target?: string;
	download?: string;
	indicate?: boolean;
}

export interface MenuUser extends MenuBase {
	type: 'user';
	user: Misskey.entities.User;
	active?: boolean;
	indicate?: boolean;
	action: MenuAction;
}

export interface MenuSwitch extends TextMenuBase {
	type: 'switch';
	ref: Ref<boolean>;
	disabled?: boolean | Ref<boolean>;
}

export interface MenuRadio extends TextMenuBase {
	type: 'radio';
	ref: Ref<OptionValue>;
	options: {
		label: string;
		value: OptionValue;
	}[];
	disabled?: boolean | Ref<boolean>;
}

export interface MenuRadioOption extends MenuBase {
	type: 'radioOption';
	text: Text;
	caption?: Text | null | undefined | ComputedRef<null | undefined>;
	action: MenuAction;
	active?: boolean | ComputedRef<boolean>;
	hidden?: boolean | ComputedRef<boolean>;
	disabled?: MaybeRef<boolean>;
	closeOnSelect?: boolean;
}

export interface MenuComponent<T extends Component = any> extends MenuBase {
	type: 'component';
	component: T;
	props?: ComponentProps<T>;
}

export interface MenuParent extends TextMenuBase {
	type: 'parent';
	disabled?: MaybeRef<boolean>;
	truncateCaption?: boolean;
	children: MenuItem[] | (() => Promise<MenuItem[]> | MenuItem[]);
}

export interface MenuGrid extends MenuBase {
	type: 'grid';
	text: Text;
	columns?: number;
	items: (MenuButton & { color?: string; status?: StatusIconStatus; title?: Text })[];
}

export interface MenuPending extends MenuBase {
	type: 'pending';
	sizingLabels?: readonly Text[];
	failed?: boolean;
}

type OuterMenuItem = MenuDivider | MenuLabel | MenuLink | MenuA | MenuUser | MenuSwitch | MenuButton | MenuRadio | MenuRadioOption | MenuComponent | MenuParent | MenuGrid;
type OuterPromiseMenuItem = Promise<MenuLabel | MenuLink | MenuA | MenuUser | MenuSwitch | MenuButton | MenuComponent | MenuParent | MenuGrid>;
interface MenuAsync {
	type: 'async';
	sizingLabels: readonly Text[];
	result: Promise<MenuButton>;
}

export type MenuItem = OuterMenuItem | OuterPromiseMenuItem | MenuAsync;
export type InnerMenuItem = MenuDivider | MenuPending | MenuLabel | MenuLink | MenuA | MenuUser | MenuSwitch | (MenuButton & { sizingLabels?: readonly Text[] }) | MenuRadio | MenuRadioOption | MenuComponent | MenuParent | MenuGrid;
