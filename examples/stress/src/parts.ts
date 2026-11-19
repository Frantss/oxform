import { createParts } from '@oxform/react';
import { mortgage } from './form';

export const { Root, Field, FieldError, FieldWarning, Submit, useForm, useField, useArray, useSelector } =
  createParts(mortgage);

export type MortgageInstance = ReturnType<typeof useForm>;
