import { handleAllowance } from "@bill-check/server";
import { server } from "../server";

export const POST = async (request: Request) =>
  handleAllowance(request, await server());
