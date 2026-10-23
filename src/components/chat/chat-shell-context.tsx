"use client";
import { createContext, useContext } from "react";

/** Lets the top bar open the mobile sidebar drawer owned by the chat layout. */
export const ChatShellContext = createContext<{ openSidebar: () => void }>({ openSidebar: () => {} });
export const useChatShell = () => useContext(ChatShellContext);
