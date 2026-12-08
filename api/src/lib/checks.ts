import { db } from "../db";
import { Limits } from "./transcript";

export const loadLimits = async (): Promise<Limits> =>
  (await db().query('SELECT min_student_turns AS "minStudent", min_model_turns AS "minModel" FROM check_settings')).rows[0];
