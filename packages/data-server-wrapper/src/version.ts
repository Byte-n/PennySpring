import {
  API_VERSION,
  API_VERSION_INVALID_CODE,
  API_VERSION_UNSUPPORTED_CODE,
  MIN_API_VERSION,
  RELEASE_VERSION,
} from '@pennyspring/api/contract';

const API_VERSION_PATTERN = /^\d+$/;

type VersionRejectionBody =
  | {
      error: string;
      code: typeof API_VERSION_INVALID_CODE;
    }
  | {
      error: string;
      code: typeof API_VERSION_UNSUPPORTED_CODE;
      apiVersion: number;
      minApiVersion: number;
      serverVersion: string;
    };

export type VersionRejection = {
  status: 400 | 426;
  body: VersionRejectionBody;
};

function rejectInvalidHeader(): VersionRejection {
  return {
    status: 400,
    body: {
      error: '版本请求头不正确',
      code: API_VERSION_INVALID_CODE,
    },
  };
}

function rejectUnsupported(
  error: string,
  clientApiVersion: number,
): VersionRejection {
  return {
    status: 426,
    body: {
      error,
      code: API_VERSION_UNSUPPORTED_CODE,
      apiVersion: clientApiVersion,
      minApiVersion: MIN_API_VERSION,
      serverVersion: RELEASE_VERSION,
    },
  };
}

export function validateClientVersion(
  headerValue: string | undefined,
): VersionRejection | null {
  if (headerValue === undefined) return null;
  if (!API_VERSION_PATTERN.test(headerValue)) return rejectInvalidHeader();

  const clientApiVersion = Number(headerValue);
  if (!Number.isSafeInteger(clientApiVersion) || clientApiVersion <= 0) {
    return rejectInvalidHeader();
  }
  if (clientApiVersion < MIN_API_VERSION) {
    return rejectUnsupported('客户端版本过旧，请升级 App', clientApiVersion);
  }
  if (clientApiVersion > API_VERSION) {
    return rejectUnsupported(
      '服务器版本过旧，请升级数据服务',
      clientApiVersion,
    );
  }
  return null;
}
