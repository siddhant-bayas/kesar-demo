import { createContext } from "react";
export const ChatBackContext = createContext<(() => void) | null>(null);
