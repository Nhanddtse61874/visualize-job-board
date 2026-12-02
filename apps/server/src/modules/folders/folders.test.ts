import { existsSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FolderListing } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from '../../app.js';
import type { Clock } from '../../clock.js';
import { toDisplayPath } from '../../storage/display.js';
import { makeTempHome } from '../../test/temp-home.js';
import { DiskFolderBrowser, isNetworkTarget, withTimeout } from './folders.service.js';

const temp = makeTempHome();
const apps: App[] = [];

async function start(demo = false, home = temp.create()): Promise<App> {
  const app = await createApp({
    config: { port: 4000, home, demo },
    system: { openTerminal: async () => undefined },
  });
  apps.push(app);
  return app;
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.server.close()));
  temp.cleanup();
});

const list = (app: App, folder?: string) =>
  app.server.inject({
    method: 'GET',
    url: folder === undefined ? '/api/folders' : `/api/folders?path=${encodeURIComponent(folder)}`,
  });
const create = (app: App, payload: object) =>
  app.server.inject({ method: 'POST', url: '/api/folders', payload });
const asDir = (dir: string) => toDisplayPath(dir, { directory: true });

describe('GET /api/folders', () => {
  it('lists only the subfolders, sorted by name, as display paths', async () => {
    const app = await start();
    const dir = temp.create();
    for (const name of ['b', 'A', '.hidden', '10', '9']) mkdirSync(path.join(dir, name));
    writeFileSync(path.join(dir, 'c.txt'), 'x');
    const response = await list(app, dir);
    expect(response.statusCode).toBe(200);
    const body = response.json<FolderListing>();
    expect(body.folders.map((folder) => folder.name)).toEqual(['.hidden', '9', '10', 'A', 'b']);
    expect(body.path).toBe(asDir(dir));
    expect(body.parent).toBe(asDir(path.dirname(dir)));
    expect(body.folders[0]?.path).toBe(asDir(path.join(dir, '.hidden')));
  });

  it('answers 404 for a missing folder and 400 for a file, a relative or a UNC path', async () => {
    const app = await start();
    const dir = temp.create();
    writeFileSync(path.join(dir, 'f.txt'), 'x');
    const missing = await list(app, path.join(dir, 'nope'));
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({
      error: { code: 'not_found', message: 'Không tìm thấy thư mục' },
    });
    const file = await list(app, path.join(dir, 'f.txt'));
    expect(file.statusCode).toBe(400);
    expect(file.json().error.message).toBe('Đây không phải thư mục');
    expect((await list(app, 'work')).statusCode).toBe(400);
    expect((await list(app, '\\\\server\\share')).statusCode).toBe(400);
    const empty = await list(app, '');
    expect(empty.statusCode).toBe(400);
    expect(empty.json().error.code).toBe('invalid_request');
  });

  it('has no parent at the root of a drive', async () => {
    const app = await start();
    const response = await list(app, path.parse(temp.create()).root);
    expect(response.statusCode).toBe(200);
    expect(response.json<FolderListing>().parent).toBeNull();
  });
});

describe('DiskFolderBrowser', () => {
  it('opens the default folder when no path is given', async () => {
    const dir = temp.create();
    const listing = await new DiskFolderBrowser({ defaultDir: dir }).list();
    expect(listing.path).toBe(asDir(dir));
  });

  it('offers the home folder and the drives of this machine', async () => {
    const roots = await new DiskFolderBrowser({ defaultDir: os.homedir() }).roots();
    expect(roots[0]).toBe('~/');
    if (process.platform === 'win32')
      expect(roots).toContain(`${path.parse(os.tmpdir()).root[0]!.toUpperCase()}:/`);
    else expect(roots).toContain('/');
  });

  it('stops waiting for a folder that does not answer', async () => {
    await expect(withTimeout(new Promise(() => undefined), 10)).rejects.toMatchObject({
      statusCode: 400,
      message: 'Thư mục không phản hồi',
    });
  });
});

describe('links to folders', () => {
  it('lists a junction or symlink that leads to a folder, and no link to a file', async () => {
    const dir = temp.create();
    const target = temp.create();
    mkdirSync(path.join(dir, 'real'));
    symlinkSync(target, path.join(dir, 'linked'), 'junction');
    writeFileSync(path.join(dir, 'f.txt'), 'x');
    const listing = await new DiskFolderBrowser({ defaultDir: dir }).list();
    expect(listing.folders.map((folder) => folder.name)).toEqual(['linked', 'real']);
  });
});

describe('links that cannot be followed', () => {
  it('recognises targets on another machine, also behind a device prefix', () => {
    for (const target of [
      '\\\\host\\share',
      '//host/share',
      '\\\\?\\UNC\\host\\share',
      '\\\\?\\unc\\host\\share',
    ]) {
      expect(isNetworkTarget(target), target).toBe(true);
    }
    for (const target of ['C:\\Users\\x', '\\\\?\\C:\\Users\\x', '/home/x', '..\\other', 'sub/dir']) {
      expect(isNetworkTarget(target), target).toBe(false);
    }
  });

  it('never opens a link to a network share, and follows a local one behind a device prefix', async () => {
    const dir = temp.create();
    const target = temp.create();
    symlinkSync(target, path.join(dir, 'share'), 'junction');
    symlinkSync(target, path.join(dir, 'local'), 'junction');
    const readlink = vi.fn(async (link: string) => {
      if (path.basename(link) === 'share') return '\\\\host\\share';
      if (path.basename(link) === 'local') return `\\\\?\\${target}`;
      throw Object.assign(new Error('not a link'), { code: 'EINVAL' }); // the target is a real folder
    });
    const canOpenFolder = vi.fn(async () => true);
    const browser = new DiskFolderBrowser({ defaultDir: dir, fs: { readlink, canOpenFolder } });
    expect((await browser.list()).folders.map((folder) => folder.name)).toEqual(['local']);
    expect(canOpenFolder).toHaveBeenCalledTimes(1);
    expect(canOpenFolder).toHaveBeenCalledWith(path.join(dir, 'local'));
  });

  it('follows a link through several hops, and leaves it out when any hop is a network share', async () => {
    const dir = temp.create();
    const target = temp.create();
    for (const name of ['direct', 'viaHop', 'viaNetwork', 'tooLong', 'broken']) {
      symlinkSync(target, path.join(dir, name), 'junction');
    }
    const hops: Record<string, string> = {
      [path.join(dir, 'direct')]: target,
      [path.join(dir, 'viaHop')]: 'hop1', // relative: next to the link
      [path.join(dir, 'hop1')]: path.join(dir, 'hop2'),
      [path.join(dir, 'hop2')]: `\\\\?\\${target}`,
      [path.join(dir, 'viaNetwork')]: 'netHop',
      [path.join(dir, 'netHop')]: '\\\\host\\share',
      [path.join(dir, 'tooLong')]: 'chain0',
      [path.join(dir, 'broken')]: 'gone',
    };
    for (let index = 0; index < 9; index++) {
      hops[path.join(dir, `chain${index}`)] = `chain${index + 1}`;
    }
    const readlink = vi.fn(async (link: string) => {
      const next = hops[link];
      if (next !== undefined) return next;
      throw Object.assign(new Error('x'), { code: path.basename(link) === 'gone' ? 'ENOENT' : 'EINVAL' });
    });
    const browser = new DiskFolderBrowser({
      defaultDir: dir,
      fs: { readlink, canOpenFolder: async () => true },
    });
    expect((await browser.list()).folders.map((folder) => folder.name)).toEqual(['direct', 'viaHop']);
  });

  it('leaves out a link whose folder cannot be opened', async () => {
    const dir = temp.create();
    symlinkSync(temp.create(), path.join(dir, 'denied'), 'junction');
    const browser = new DiskFolderBrowser({
      defaultDir: dir,
      fs: { canOpenFolder: async () => Promise.reject(Object.assign(new Error('no'), { code: 'EPERM' })) },
    });
    expect((await browser.list()).folders).toEqual([]);
  });
});

describe('reads that run at the same time', () => {
  const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

  it('share the one read of a healthy folder', async () => {
    const dir = temp.create();
    const readFolder = vi.fn(async () => {
      await tick();
      return [
        { name: 'a', isDirectory: () => true, isFile: () => false, isSymbolicLink: () => false },
      ] as never[];
    });
    const browser = new DiskFolderBrowser({ defaultDir: dir, fs: { readFolder } });
    // The picker asks twice when it opens (React StrictMode in development): both are answered.
    const [first, second] = await Promise.all([browser.list(dir), browser.list(dir)]);
    expect(readFolder).toHaveBeenCalledTimes(1);
    expect(first.folders.map((folder) => folder.name)).toEqual(['a']);
    expect(second.folders.map((folder) => folder.name)).toEqual(['a']);
    // Once it has ended, the next request reads again.
    await browser.list(dir);
    expect(readFolder).toHaveBeenCalledTimes(2);
  });

  it('list two links to the same target, both', async () => {
    const dir = temp.create();
    const link = (name: string) => ({
      name,
      isDirectory: () => false,
      isFile: () => false,
      isSymbolicLink: () => true,
    });
    const readFolder = vi.fn(async () => [link('one'), link('two')] as never[]);
    const readlink = vi.fn(async (at: string) => {
      await tick();
      if (path.basename(at) === 'target') throw Object.assign(new Error('not a link'), { code: 'EINVAL' });
      return 'target';
    });
    const canOpenFolder = vi.fn(async () => {
      await tick();
      return true;
    });
    const browser = new DiskFolderBrowser({ defaultDir: dir, fs: { readFolder, readlink, canOpenFolder } });
    const listing = await browser.list(dir);
    expect(listing.folders.map((folder) => folder.name)).toEqual(['one', 'two']);
    // The shared hop of the chain was read once.
    expect(readlink.mock.calls.filter(([at]) => path.basename(at) === 'target')).toHaveLength(1);
  });
});

describe('a read that never comes back', () => {
  afterEach(() => vi.useRealTimers());

  it('is not started again while the earlier one still hangs, and is after it ended', async () => {
    vi.useFakeTimers();
    const dir = temp.create();
    let end: (entries: never[]) => void = () => undefined;
    const readFolder = vi.fn(
      () =>
        new Promise<never[]>((resolve) => {
          end = resolve;
        }),
    );
    const browser = new DiskFolderBrowser({ defaultDir: dir, fs: { readFolder } });

    const first = browser.list(dir);
    const refused = expect(first).rejects.toThrow('Thư mục không phản hồi');
    await vi.advanceTimersByTimeAsync(5000);
    await refused;
    expect(readFolder).toHaveBeenCalledTimes(1);

    // Opening it again does not take another thread: it is refused at once.
    for (let i = 0; i < 6; i++) await expect(browser.list(dir)).rejects.toThrow('Thư mục không phản hồi');
    expect(readFolder).toHaveBeenCalledTimes(1);

    // Another folder is not affected.
    const other = path.join(dir, 'other');
    readFolder.mockImplementationOnce(() => Promise.resolve([]));
    await expect(browser.list(other)).resolves.toMatchObject({ folders: [] });

    // Once the hung read ends, the folder can be opened again.
    end([]);
    await vi.advanceTimersByTimeAsync(0);
    readFolder.mockImplementationOnce(() => Promise.resolve([]));
    await expect(browser.list(dir)).resolves.toMatchObject({ folders: [] });
    expect(readFolder).toHaveBeenCalledTimes(3);
  });

  it('is also kept for the checks of link entries', async () => {
    vi.useFakeTimers();
    const dir = temp.create();
    const link = { name: 'l', isDirectory: () => false, isFile: () => false, isSymbolicLink: () => false };
    const canOpenFolder = vi.fn(() => new Promise<boolean>(() => undefined));
    const readFolder = vi.fn(() => Promise.resolve([link] as never[]));
    const browser = new DiskFolderBrowser({ defaultDir: dir, fs: { readFolder, canOpenFolder } });

    const first = browser.list(dir);
    await vi.advanceTimersByTimeAsync(5000);
    expect((await first).folders).toEqual([]);
    const second = browser.list(dir);
    await vi.advanceTimersByTimeAsync(0);
    expect((await second).folders).toEqual([]);
    // The entry is left out at once the second time: its earlier check still hangs.
    expect(canOpenFolder).toHaveBeenCalledTimes(1);
  });
});

describe.runIf(process.platform === 'win32')('drives', () => {
  it('does not probe a drive again while its earlier probe has not answered', async () => {
    const at = { now: new Date(2030, 0, 1) };
    const clock: Clock = { now: () => new Date(at.now) };
    const probed: string[] = [];
    const isDriveReady = vi.fn((root: string) => {
      probed.push(root);
      return root.startsWith('C')
        ? new Promise<boolean>(() => undefined)
        : Promise.resolve(root.startsWith('D'));
    });
    const browser = new DiskFolderBrowser({ defaultDir: temp.create(), clock, fs: { isDriveReady } });
    expect(await browser.roots()).toEqual(['~/', 'D:/']);
    at.now = new Date(at.now.getTime() + 31_000);
    expect(await browser.roots()).toEqual(['~/', 'D:/']);
    expect(probed.filter((root) => root.startsWith('C'))).toHaveLength(1);
    expect(probed.filter((root) => root.startsWith('D'))).toHaveLength(2);
  });

  const at = { now: new Date(2030, 0, 1, 0, 0, 0) };
  const clock: Clock = { now: () => new Date(at.now) };

  it('probes the drives once for concurrent calls and reuses the answer for 30 seconds', async () => {
    const browser = new DiskFolderBrowser({ defaultDir: temp.create(), clock });
    const [first, second] = await Promise.all([browser.roots(), browser.roots()]);
    expect(second).toBe(first);
    at.now = new Date(at.now.getTime() + 29_000);
    expect(await browser.roots()).toBe(first);
    at.now = new Date(at.now.getTime() + 2_000);
    const again = await browser.roots();
    expect(again).not.toBe(first);
    expect(again).toEqual(first);
  });
});

describe('POST /api/folders', () => {
  it('creates a subfolder and opens it', async () => {
    const app = await start();
    const dir = temp.create();
    const response = await create(app, { parent: dir, name: 'Bản mới' });
    expect(response.statusCode).toBe(200);
    expect(existsSync(path.join(dir, 'Bản mới'))).toBe(true);
    const body = response.json<FolderListing>();
    expect(body.path).toBe(asDir(path.join(dir, 'Bản mới')));
    expect(body.folders).toEqual([]);
  });

  it('refuses bad names and existing folders without touching the disk', async () => {
    const app = await start();
    const dir = temp.create();
    for (const name of ['..', '.', 'a/b', 'a\\b', 'a:b', 'a*b', 'con', 'LPT1.txt', 'x.']) {
      const response = await create(app, { parent: dir, name });
      expect(response.statusCode, name).toBe(400);
      expect(response.json().error.message).toBe('Tên thư mục không hợp lệ');
    }
    mkdirSync(path.join(dir, 'taken'));
    const taken = await create(app, { parent: dir, name: 'taken' });
    expect(taken.statusCode).toBe(400);
    expect(taken.json().error.message).toBe('Đã có thư mục tên này');
    expect(readdirSync(dir)).toEqual(['taken']);
    const empty = await create(app, { parent: dir, name: '' });
    expect(empty.statusCode).toBe(400);
    expect(empty.json().error.code).toBe('invalid_request');
  });

  it('answers 404 when the parent folder is gone', async () => {
    const app = await start();
    const response = await create(app, { parent: path.join(temp.create(), 'gone'), name: 'x' });
    expect(response.statusCode).toBe(404);
  });
});

describe('demo mode', () => {
  it('shows the sample folders of the design and writes nothing', async () => {
    const home = path.join(temp.create(), 'never-created');
    const app = await start(true, home);
    const names = async (folder: string) =>
      (await list(app, folder)).json<FolderListing>().folders.map((f) => f.name);
    expect(await names('~/dev-cockpit/logs/')).toEqual([
      '1on1',
      'agent',
      'grade',
      'inbox',
      'meeting',
      'note',
      'plan',
      'sharing',
      'tool',
    ]);
    expect(await names('~/.claude/plugins/')).toEqual(['aidd-game', 'aidd-platform']);
    expect((await list(app)).json<FolderListing>().path).toBe('~/');
    const roots = await app.server.inject({ method: 'GET', url: '/api/folders/roots' });
    expect(roots.json()).toEqual(['~/', 'C:/', 'E:/']);
    const made = await create(app, { parent: '~/dev-cockpit/', name: 'x' });
    expect(made.json()).toEqual({ path: '~/dev-cockpit/x/', parent: '~/dev-cockpit/', folders: [] });
    // The folder lasts in memory, as in the prototype, and is listed next to the sample ones.
    expect(await names('~/dev-cockpit/')).toEqual(['exports', 'logs', 'x']);
    expect((await list(app, '~/nope/')).statusCode).toBe(404);
    expect(existsSync(home)).toBe(false);
  });
});
