import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC = "isPublic";

// Every route requires a logged-in user unless marked @Public(), on a handler or a whole controller.
export const Public = () => SetMetadata(IS_PUBLIC, true);
