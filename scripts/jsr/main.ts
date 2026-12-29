import { createParts as preact } from '@oxform/preact';
import { createParts as react } from '@oxform/react';
import { createParts as solid } from '@oxform/solid';
import { login } from './login.ts';

if (!preact(login).Root || !react(login).Root || !solid(login).Root) throw new Error('Missing form root');
