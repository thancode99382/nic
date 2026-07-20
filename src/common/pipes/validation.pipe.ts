import { Injectable } from '@nestjs/common';
import {
  ValidationPipe as NestValidationPipe,
  ValidationPipeOptions,
} from '@nestjs/common';

const options: ValidationPipeOptions = {
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: {
    enableImplicitConversion: true,
  },
};

@Injectable()
export class ValidationPipe extends NestValidationPipe {
  constructor() {
    super(options);
  }
}
