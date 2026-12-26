import type { ApiError } from '@el-flaco/contracts';

export function errorBody(code: string, message: string, requestId: string): ApiError {
  return { error: { code, message, requestId } };
}
