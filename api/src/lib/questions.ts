import { db } from "../db";
import { Question } from "./profile";

export const loadQuestions = async (): Promise<Question[]> =>
  (await db().query("SELECT id, scope, type, options, core, required, retired FROM questions")).rows;
