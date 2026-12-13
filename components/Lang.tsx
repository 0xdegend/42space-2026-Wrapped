"use client";

// The visitor's language, for everything under the stage.
import { createContext, useContext } from "react";
import { COPY, type Copy, type Lang } from "@/lib/i18n";

const Ctx = createContext<{ lang: Lang; t: Copy }>({ lang: "en", t: COPY.en });
export const LangProvider = Ctx.Provider;
export const useLang = () => useContext(Ctx);
