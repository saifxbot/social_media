const statusMessages: Record<number, string> = {
  401: 'Your session has expired. Please sign in again.',
  403: 'You do not have permission to perform this action.',
  404: 'The requested content is unavailable or no longer exists.',
};

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function getApiErrorMessage(status: number, fallback = 'Something went wrong. Please try again.') {
  return statusMessages[status] ?? fallback;
}

function getResponseError(data: unknown): { message?: string; code?: string } {
  if (!data || typeof data !== 'object') return {};

  const body = data as Record<string, unknown>;
  const error = body.error;

  if (typeof error === 'string') return { message: error };

  if (error && typeof error === 'object') {
    const apiError = error as Record<string, unknown>;
    return {
      message: typeof apiError.message === 'string' ? apiError.message : undefined,
      code: typeof apiError.code === 'string' ? apiError.code : undefined,
    };
  }

  return {
    message:
      typeof body.message === 'string'
        ? body.message
        : typeof body.errorMessage === 'string'
        ? body.errorMessage
        : undefined,
    code: typeof body.code === 'string' ? body.code : undefined,
  };
}

export async function getApiError(response: Response, fallback?: string): Promise<ApiError> {
  let data: unknown;

  try {
    data = await response.json();
  } catch {
    data = undefined;
  }

  const { message, code } = getResponseError(data);
  return new ApiError(response.status, getApiErrorMessage(response.status, message ?? fallback), code);
}

export async function ensureApiSuccess(response: Response, fallback?: string): Promise<Response> {
  if (!response.ok) throw await getApiError(response, fallback);
  return response;
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
