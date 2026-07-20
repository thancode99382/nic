export interface SocketAckResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}
