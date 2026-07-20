# NestJS Common Folder Guide

The `src/common` folder is the central hub for all **shared, reusable utilities** in a NestJS project. If a piece of code is not specific to just one feature (like "Users" or "Messages") and needs to be used globally across the entire application, it goes in the `common` directory.

Here is a breakdown of every subfolder inside `src/common` with clear examples of how they work.

---

## 1. `decorators`
**What it is:** Custom TypeScript decorators (those `@Name` tags you put above classes, methods, or parameters) to extract data or add metadata easily.

**Example from the project:** `@CurrentUser()`
Instead of writing `req.user.userId` in every single controller method, we created a custom parameter decorator.

**How we made it:**
```typescript
// src/common/decorators/current-user.decorator.ts
export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.user; // Pulls the decoded JWT payload from the request
  },
);
```

**How we use it:**
```typescript
@Post('sign-out')
async signOut(@CurrentUser() user: JwtUser) {
  // Now we have the user exactly when we need it!
  await this.authService.signOut(user.userId);
}
```

---

## 2. `enums`
**What it is:** A centralized place to store static lists of constants (Enums) used across multiple files or databases.

**Example from the project:** `MessageType`
We need to know if a message is text, an image, or a system notification.

**How we made it:**
```typescript
// src/common/enums/index.ts
export enum MessageType {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  FILE = 'FILE',
  SYSTEM = 'SYSTEM',
}
```

**How we use it:**
```typescript
@Column({ type: 'enum', enum: MessageType, default: MessageType.TEXT })
type: MessageType;
```

---

## 3. `filters`
**What it is:** Exception Filters catch errors thrown in your application and let you format them before sending them back to the user or client. 

**Example from the project:** `WsExceptionFilter`
By default, NestJS handles HTTP errors well, but WebSockets crash or send ugly errors if something breaks. We made a filter specifically to catch WebSocket errors and format them nicely.

**How we made it:**
```typescript
// src/common/filters/ws-exception.filter.ts
@Catch()
export class WsExceptionFilter extends BaseWsExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const client = host.switchToWs().getClient();
    // Catch the error and send a clean "exception" event back to the frontend
    client.emit('exception', {
      success: false,
      error: exception instanceof Error ? exception.message : 'Unknown error',
    });
  }
}
```

---

## 4. `guards`
**What it is:** Guards are the bouncers of your application. They run *before* a request reaches your controller and return `true` (let them in) or `false` (throw a 401 Unauthorized error).

**Example from the project:** `JwtAuthGuard`
We use this to protect all our API routes so only logged-in users with a valid JWT token can access them.

**How we made it:**
```typescript
// src/common/guards/jwt-auth.guard.ts
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  // This checks if the user has a valid JWT token in their cookies.
  // We made it global, so it protects EVERY route by default!
}
```

**How we use it:**
```typescript
// To skip the global guard for public routes like "Sign Up", we use the @Public() decorator (also from common!)
@Public()
@Post('sign-up')
signUp(@Body() dto: SignUpDto) { ... }
```

---

## 5. `interceptors`
**What it is:** Interceptors wrap around your controllers. They can see a request *before* it hits the controller, and they can intercept the response *after* the controller finishes but before it goes to the user.

**Example from the project:** `ResponseInterceptor`
We want every single API response to look exactly the same so the frontend team has an easy time. We want `{ success: true, data: ... }`. Instead of typing that in every controller, an interceptor does it automatically.

**How we made it:**
```typescript
// src/common/interceptors/response.interceptor.ts
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, any> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map((data) => ({
        success: true,               // Automatically inject success: true
        data: data || null,          // Automatically inject the data
        meta: null,
        timestamp: new Date().toISOString(), // Add a timestamp!
      })),
    );
  }
}
```

---

## 6. `pipes`
**What it is:** Pipes do two things: **Validation** (checking if data is correct) and **Transformation** (converting data, like turning a string "1" into a number `1`).

**Example from the project:** `ValidationPipe`
When a user signs up, we need to ensure their phone number and password meet our requirements.

**How we made it:**
```typescript
// src/common/pipes/validation.pipe.ts
const options = {
  whitelist: true, // Strips away any fields hackers try to inject that aren't in our DTO!
  forbidNonWhitelisted: true, // Throws an error if they try to inject bad fields
};
// We apply this globally in main.ts
```

**How we use it:**
```typescript
export class SignUpDto {
  @IsString()
  @MinLength(8) // The Pipe reads this and automatically throws an error if the password is too short!
  password: string;
}
```

---

## 7. `types`
**What it is:** A place to define TypeScript Interfaces and Types that are used across multiple different domains.

**Example from the project:** `Paginated<T>`
Many different controllers need to return paginated lists (lists of users, lists of messages, lists of friends). We created one generic Type to handle them all.

**How we made it:**
```typescript
// src/common/types/pagination.types.ts
export interface Paginated<T> {
  data: T[]; // The actual array of items (users, messages, etc)
  meta: {
    total: number;
    page: number;
    lastPage: number;
  };
}
```

**How we use it:**
```typescript
// In ConversationsService
async findAllForUser(): Promise<Paginated<ConversationEntity>> {
   // Returns the generic type format!
}
```
