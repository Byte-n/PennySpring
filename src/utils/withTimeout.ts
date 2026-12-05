const DEFAULT_TIMEOUT_MESSAGE = '请求超时，请稍后再试';

/** 给 Promise 加超时；超时后以给定中文错误拒绝，原 Promise 结果被忽略。 */
export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string = DEFAULT_TIMEOUT_MESSAGE,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      value => {
        clearTimeout(timer);
        resolve(value);
      },
      error => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
