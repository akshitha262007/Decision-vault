import { type ClientSchema, a, defineData } from '@aws-amplify/backend';

const schema = a.schema({
  Decision: a
    .model({
      title: a.string().required(),
      notes: a.string(),
      category: a.enum(['Career', 'Finance', 'Product', 'Personal']),
      confidence: a.integer().required(),
      status: a.enum(['Pending', 'WorkedOut', 'Regret']),
      lesson: a.string(),
    })
    .authorization((allow) => [allow.publicApiKey()]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'apiKey',
    apiKeyAuthorizationMode: {
      expiresInDays: 30,
    },
  },
});
