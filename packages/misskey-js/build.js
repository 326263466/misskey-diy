import * as esbuild from 'esbuild';
import { execa } from 'execa';
import { buildEsmPackage } from '../../scripts/lib/build-esm-package.mjs';

await buildEsmPackage(import.meta.dirname, esbuild, execa);
