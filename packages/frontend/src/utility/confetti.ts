/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import _confetti from 'canvas-confetti';
import * as os from '@/os.js';
import { prefer } from '@/preferences.js';

export function likeBurst(target: EventTarget | null | undefined): void {
	if (!prefer.s.animation || !(target instanceof HTMLElement) || !target.isConnected) return;
	const rect = (target.querySelector('i') ?? target).getBoundingClientRect();
	const x = (rect.left + rect.width / 2) / window.innerWidth;
	const y = (rect.top + rect.height / 2) / window.innerHeight;
	if (rect.width === 0 || rect.height === 0 || x < 0 || x > 1 || y < 0 || y > 1) return;

	void _confetti({
		particleCount: 16,
		spread: 360,
		startVelocity: 4,
		decay: 0.82,
		gravity: 0.15,
		ticks: 28,
		scalar: 0.65,
		shapes: ['circle'],
		colors: ['#ff4d79', '#ff93ab', '#ffd166'],
		origin: { x, y },
		zIndex: os.claimZIndex('high'),
		disableForReducedMotion: true,
	});
}

export function confetti(options: { duration?: number; } = {}) {
	if (!prefer.s.animation) return;

	const duration = options.duration ?? 1000 * 4;
	const animationEnd = Date.now() + duration;
	const defaults = {
		startVelocity: 30,
		spread: 360,
		ticks: 60,
		zIndex: os.claimZIndex('high'),
	} satisfies _confetti.Options;

	function randomInRange(min: number, max: number) {
		return Math.random() * (max - min) + min;
	}

	const interval = window.setInterval(() => {
		const timeLeft = animationEnd - Date.now();

		if (timeLeft <= 0) {
			return window.clearInterval(interval);
		}

		const particleCount = 50 * (timeLeft / duration);
		// since particles fall down, start a bit higher than random
		_confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } }));
		_confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } }));
	}, 250);
}
