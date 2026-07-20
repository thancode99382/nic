const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('./src/app.module');
const { MessagesService } = require('./src/modules/messages/messages.service');
const { ConversationsService } = require('./src/modules/conversations/conversations.service');

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const messagesService = app.get(MessagesService);
  const convService = app.get(ConversationsService);

  const convId = '9c301ea6-9766-4b61-b8bc-ce252b632945';
  const messages = await messagesService['messagesRepository'].repo.find({
    where: { conversationId: convId },
    relations: ['sender', 'replyTo']
  });

  if (messages.length > 0) {
    const msg = messages[0];
    try {
      JSON.stringify(msg);
      console.log('JSON.stringify SUCCESS');
    } catch (e) {
      console.log('JSON.stringify ERROR:', e.message);
      
      // Let's find the cycle
      const cache = new Set();
      JSON.stringify(msg, (key, value) => {
        if (typeof value === 'object' && value !== null) {
          if (cache.has(value)) {
            console.log('Cycle at key:', key);
            return;
          }
          cache.add(value);
        }
        return value;
      });
    }
  } else {
    console.log('No messages found');
  }

  await app.close();
}

bootstrap();
