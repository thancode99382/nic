import { Socket } from 'socket.io';

export interface JwtUser {
  userId: string;
  phoneNumber: string;
}

export interface AuthenticatedSocket extends Socket {
  data: {
    user: JwtUser;
  };
}
