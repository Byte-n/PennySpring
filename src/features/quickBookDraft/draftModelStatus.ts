import type { Api } from '@pennyspring/api';

import type {
  AgentModelConfig,
  AgentProviderConfig,
} from '../../agent/providers/types';
import { resolveQuickBookModel } from '../quickBook/validation';

export type DraftModelStatus =
  | {
      ok: true;
      provider: AgentProviderConfig;
      model: AgentModelConfig;
      apiKey: string;
    }
  | { ok: false; reason: string };

function toReason(error: unknown): string {
  const message = error instanceof Error ? error.message.trim() : '';
  return message === '' ? '无法读取 AI 记账配置' : message;
}

/**
 * 解析账本的 AI 记账配置：提供商、模型、图片能力与 API Key。
 * 只返回结果不抛异常，供生成前与选择账本时统一判断可用性。
 */
export async function resolveDraftModelStatus(
  api: Api,
  booksId: number,
): Promise<DraftModelStatus> {
  try {
    const [selection, providers] = await Promise.all([
      api.quickBook.getSelection(),
      api.provider.getAll(),
    ]);
    const resolution = resolveQuickBookModel(providers, selection);
    if (!resolution.ok) {
      return {
        ok: false,
        reason:
          resolution.reason === 'provider-missing'
            ? '请先在 AI 记账设置中选择 AI 提供商。'
            : resolution.reason === 'model-missing'
              ? '请先在 AI 记账设置中选择模型。'
              : '所选模型不支持图片输入，请重新选择。',
      };
    }
    const apiKey = await api.credential.getKey(
      booksId,
      resolution.provider.id,
    );
    if (!apiKey) {
      return { ok: false, reason: '所选提供商还没有保存 API Key。' };
    }
    return {
      ok: true,
      provider: resolution.provider,
      model: resolution.model,
      apiKey,
    };
  } catch (error: unknown) {
    return { ok: false, reason: toReason(error) };
  }
}
