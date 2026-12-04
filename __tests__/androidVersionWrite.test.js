jest.mock('node:fs/promises', () => ({
  readFile: jest.fn(),
  writeFile: jest.fn(),
}));

const { readFile, writeFile } = require('node:fs/promises');

const {
  readVersionState,
  writeVersionState,
} = require('../scripts/android/version');

function mockVersionFile(state) {
  readFile.mockResolvedValue(JSON.stringify(state));
  writeFile.mockResolvedValue();
}

describe('Android 版本文件写入', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('写入新版本名时保留 minApiVersion', async () => {
    mockVersionFile({
      versionCode: 105,
      versionName: '0.1.5',
      minApiVersion: 101,
    });

    await writeVersionState('0.1.6');

    const content = JSON.parse(writeFile.mock.calls[0][1]);
    expect(content).toEqual({
      versionCode: 106,
      versionName: '0.1.6',
      minApiVersion: 101,
    });
  });

  it('minApiVersion 高于 versionCode 时拒绝读取版本文件', async () => {
    mockVersionFile({
      versionCode: 105,
      versionName: '0.1.5',
      minApiVersion: 106,
    });

    await expect(readVersionState()).rejects.toThrow('minApiVersion');
  });
});
