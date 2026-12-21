export interface IdempotencyExecutionResult<T> {
  statusCode: number;
  body: T;
  replayed: boolean;
}

export interface ExecuteInTenantTxQueryRow<T = unknown> {
  id: string;
  request_hash: string;
  status: string;
  response_status_code: number | null;
  response_body_json: T | null;
}
