import { handleRead } from "@bill-check/server";
import { server } from "../server";

export const POST = async (request: Request) =>
  handleRead(request, await server());
