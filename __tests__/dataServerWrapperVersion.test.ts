import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  API_VERSION,
  API_VERSION_HEADER,
  API_VERSION_INVALID_CODE,
  API_VERSION_UNSUPPORTED_CODE,
  MIN_API_VERSION,
  RELEASE_VERSION,
} from '@pennyspring/api/contract';
import type { Api } from '@pennyspring/data';

import { createServer } from '../packages/data-server-wrapper/src/server';

const SERVER_TOKEN = 'test-token-0123456789';
const AUTH_HEADERS = { authorization: `Bearer ${SERVER_TOKEN}` };
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MEDIA_FILE_NAME = '123e4567-e89b-12d3-a456-426614174000.png';

type App = ReturnType<typeof createServer>;

function createApi() {
  const getAll = jest.fn(async () => []);
  const api = { book: { getAll } } as unknown as Api;
  return { api, getAll };
}

async function rpcRequest(app: App, versionHeader?: string): Promise<Response> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...AUTH_HEADERS,
  };
  if (versionHeader !== undefined) {
    headers[API_VERSION_HEADER] = versionHeader;
  }
  return app.request('/api/book/getAll', {
    method: 'POST',
    headers,
    body: JSON.stringify([]),
  });
}

interface VersionUnsupportedBody {
  error: string;
  code: string;
  apiVersion: number;
  minApiVersion: number;
  serverVersion: string;
}

describe('data-server 版本门禁', () => {
  it('无版本头时按旧客户端直接放行 RPC 请求', async () => {
    const { api, getAll } = createApi();
    const app = createServer(api, { token: SERVER_TOKEN });

    const response = await rpcRequest(app);

    expect(response.status).toBe(200);
    expect(getAll).toHaveBeenCalledWith();
  });

  it('版本头等于最低支持版本时放行', async () => {
    const { api, getAll } = createApi();
    const app = createServer(api, { token: SERVER_TOKEN });

    const response = await rpcRequest(app, String(MIN_API_VERSION));

    expect(response.status).toBe(200);
    expect(getAll).toHaveBeenCalledWith();
  });

  it('版本头等于服务端 API 版本时放行', async () => {
    const { api, getAll } = createApi();
    const app = createServer(api, { token: SERVER_TOKEN });

    const response = await rpcRequest(app, String(API_VERSION));

    expect(response.status).toBe(200);
    expect(getAll).toHaveBeenCalledWith();
  });

  it('版本头低于最低支持版本时返回 426 并提示升级 App', async () => {
    const { api, getAll } = createApi();
    const app = createServer(api, { token: SERVER_TOKEN });

    const response = await rpcRequest(app, String(MIN_API_VERSION - 1));

    expect(response.status).toBe(426);
    expect(await response.json()).toEqual({
      error: '客户端版本过旧，请升级 App',
      code: API_VERSION_UNSUPPORTED_CODE,
      apiVersion: MIN_API_VERSION - 1,
      minApiVersion: MIN_API_VERSION,
      serverVersion: RELEASE_VERSION,
    } satisfies VersionUnsupportedBody);
    expect(getAll).not.toHaveBeenCalled();
  });

  it('版本头高于服务端 API 版本时返回 426 并提示升级数据服务', async () => {
    const { api, getAll } = createApi();
    const app = createServer(api, { token: SERVER_TOKEN });

    const response = await rpcRequest(app, String(API_VERSION + 1));

    expect(response.status).toBe(426);
    expect(await response.json()).toEqual({
      error: '服务器版本过旧，请升级数据服务',
      code: API_VERSION_UNSUPPORTED_CODE,
      apiVersion: API_VERSION + 1,
      minApiVersion: MIN_API_VERSION,
      serverVersion: RELEASE_VERSION,
    } satisfies VersionUnsupportedBody);
    expect(getAll).not.toHaveBeenCalled();
  });

  it.each(['abc', '12.5', '-1', ''])(
    '版本头 %p 非法时返回 400 且不调用业务',
    async versionHeader => {
      const { api, getAll } = createApi();
      const app = createServer(api, { token: SERVER_TOKEN });

      const response = await rpcRequest(app, versionHeader);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: '版本请求头不正确',
        code: API_VERSION_INVALID_CODE,
      });
      expect(getAll).not.toHaveBeenCalled();
    },
  );

  it('鉴权先于版本校验', async () => {
    const { api, getAll } = createApi();
    const app = createServer(api, { token: SERVER_TOKEN });

    const response = await app.request('/api/book/getAll', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer wrong-token-0123456789',
        [API_VERSION_HEADER]: String(MIN_API_VERSION - 1),
      },
      body: JSON.stringify([]),
    });

    expect(response.status).toBe(401);
    expect(getAll).not.toHaveBeenCalled();
  });
});

describe('data-server 版本门禁与媒体路由', () => {
  let mediaDir: string;

  beforeEach(() => {
    mediaDir = mkdtempSync(path.join(os.tmpdir(), 'pennyspring-media-'));
    writeFileSync(path.join(mediaDir, MEDIA_FILE_NAME), PNG_BYTES);
  });

  afterEach(() => {
    rmSync(mediaDir, { recursive: true, force: true });
  });

  it('媒体 GET 豁免版本校验', async () => {
    const { api } = createApi();
    const app = createServer(api, { mediaDir, token: SERVER_TOKEN });

    const response = await app.request(`/api/media/${MEDIA_FILE_NAME}`, {
      headers: {
        ...AUTH_HEADERS,
        [API_VERSION_HEADER]: String(MIN_API_VERSION - 1),
      },
    });

    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it('媒体上传仍受版本校验约束', async () => {
    const { api } = createApi();
    const app = createServer(api, { mediaDir, token: SERVER_TOKEN });

    const response = await app.request('/api/media/upload', {
      method: 'POST',
      headers: {
        ...AUTH_HEADERS,
        [API_VERSION_HEADER]: String(MIN_API_VERSION - 1),
      },
    });

    expect(response.status).toBe(426);
    expect(await response.json()).toEqual({
      error: '客户端版本过旧，请升级 App',
      code: API_VERSION_UNSUPPORTED_CODE,
      apiVersion: MIN_API_VERSION - 1,
      minApiVersion: MIN_API_VERSION,
      serverVersion: RELEASE_VERSION,
    });
  });
});
