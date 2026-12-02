import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { makeTempHome } from '../test/temp-home.js';
import { isSameFolder } from './display.js';
import { FolderError, requireDirectory, resolveFolderInput } from './folder-path.js';

const temp = makeTempHome();
afterEach(() => temp.cleanup());

describe('resolveFolderInput', () => {
  it('expands ~ to the home folder', () => {
    expect(resolveFolderInput('~')).toBe(os.homedir());
    expect(resolveFolderInput('~/dev-cockpit/logs/')).toBe(path.join(os.homedir(), 'dev-cockpit', 'logs'));
    expect(resolveFolderInput('~\\x')).toBe(path.join(os.homedir(), 'x'));
  });

  it.runIf(process.platform === 'win32')(
    'accepts Windows paths with either separator and upper-cases the drive',
    () => {
      expect(resolveFolderInput('e:/work/')).toBe('E:\\work');
      expect(resolveFolderInput('E:\\work\\..\\x')).toBe('E:\\x');
      expect(resolveFolderInput('E:')).toBe('E:\\');
    },
  );

  it('strips the double quotes of "Copy as path" in Explorer', () => {
    expect(resolveFolderInput('"~/x"')).toBe(resolveFolderInput('~/x'));
    expect(resolveFolderInput('  "~/x"  ')).toBe(resolveFolderInput('~/x'));
    if (process.platform === 'win32') expect(resolveFolderInput('"E:\\work"')).toBe('E:\\work');
    expect(() => resolveFolderInput('""')).toThrow(FolderError);
  });

  it('refuses relative, UNC, device and empty paths with 400', () => {
    const bad = [
      '',
      '   ',
      'work',
      './work',
      '..\\work',
      '~user/x',
      '\\\\server\\share',
      '//server/share',
      '\\\\?\\C:\\x',
      'a\0b',
    ];
    if (process.platform === 'win32') bad.push('/work', 'C:work');
    for (const input of bad) {
      let thrown: unknown;
      try {
        resolveFolderInput(input);
      } catch (error) {
        thrown = error;
      }
      expect(thrown, JSON.stringify(input)).toBeInstanceOf(FolderError);
      expect((thrown as FolderError).statusCode).toBe(400);
    }
  });
});

describe('requireDirectory', () => {
  it('accepts a folder and answers 404 for a missing path or a file', () => {
    const dir = temp.create();
    const file = path.join(dir, 'a.txt');
    writeFileSync(file, 'x');
    expect(() => requireDirectory(dir)).not.toThrow();
    for (const bad of [path.join(dir, 'missing'), file]) {
      expect(() => requireDirectory(bad)).toThrow(
        expect.objectContaining({ statusCode: 404, message: 'Không tìm thấy thư mục' }),
      );
    }
  });
});

describe('isSameFolder', () => {
  it('ignores a trailing separator, and case on Windows', () => {
    const dir = temp.create();
    mkdirSync(path.join(dir, 'x'));
    expect(isSameFolder(dir, dir + path.sep)).toBe(true);
    if (process.platform === 'win32') expect(isSameFolder('C:\\A\\logs', 'c:\\a\\LOGS')).toBe(true);
    expect(isSameFolder(dir, path.join(dir, 'x'))).toBe(false);
  });
});
