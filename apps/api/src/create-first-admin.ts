import { createInterface } from "node:readline/promises";
import dotenv from "dotenv";
import { displayNameSchema, passwordSchema, usernameSchema } from "./validation.js";
import { lockStaffAccounts } from "./staff-lock.js";

dotenv.config({ path: new URL("../.env", import.meta.url), quiet: true });

async function askLine(prompt: string): Promise<string> {
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await readline.question(prompt);
  } finally {
    readline.close();
  }
}

function askPasswordPair(): Promise<[string, string]> {
  const input = process.stdin;
  if (!input.isTTY) throw new Error("Run this command in an interactive terminal to enter the password securely.");

  process.stdout.write("Password (12+ characters): ");
  input.setRawMode(true);
  input.resume();

  return new Promise((resolve, reject) => {
    const values = ["", ""];
    let activePassword = 0;
    let skipLineFeed = false;
    const cleanup = () => {
      input.setRawMode(false);
      input.pause();
      input.off("data", onData);
      input.off("error", onError);
      process.stdout.write("\n");
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const onData = (chunk: Buffer) => {
      for (const character of chunk.toString("utf8")) {
        if (skipLineFeed) {
          skipLineFeed = false;
          if (character === "\n") continue;
        }
        if (character === "\u0003") {
          cleanup();
          reject(new Error("Administrator setup was cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          if (character === "\r") skipLineFeed = true;
          if (activePassword === 0) {
            activePassword = 1;
            process.stdout.write("\nConfirm password: ");
          } else {
            cleanup();
            resolve([values[0]!, values[1]!]);
            return;
          }
        }
        if (character === "\u007f" || character === "\b") {
          values[activePassword] = [...values[activePassword]!].slice(0, -1).join("");
        } else if (character >= " ") {
          values[activePassword] += character;
        }
      }
    };

    input.on("data", onData);
    input.once("error", onError);
  });
}

function writeLine(message: string): Promise<void> {
  return new Promise((resolve, reject) => {
    process.stdout.write(`${message}\n`, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

const { prisma } = await import("./db.js");
const { hashPassword } = await import("./staff-security.js");

try {
  if (!process.stdin.isTTY) {
    throw new Error("Run this command in an interactive terminal to create the first Administrator securely.");
  }
  const username = usernameSchema.parse(await askLine("Administrator username: "));
  const displayName = displayNameSchema.parse(await askLine("Administrator display name: "));
  const [enteredPassword, confirmation] = await askPasswordPair();
  const password = passwordSchema.parse(enteredPassword);
  if (password !== confirmation) throw new Error("The passwords do not match.");

  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (transaction) => {
    await lockStaffAccounts(transaction);
    if (await transaction.staff.count() > 0) {
      throw new Error("Staff accounts already exist. Create additional accounts from the signed-in app.");
    }
    await transaction.staff.create({
      data: {
        username,
        displayName,
        passwordHash,
        role: "ADMINISTRATOR",
      },
    });
  });
  await writeLine("Initial Administrator account created. Sign in with the username you entered.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not create the initial Administrator account.");
  process.exitCode = 1;
} finally {
  process.stdin.pause();
  process.stdin.unref();
  await prisma.$disconnect();
  process.stdin.destroy();
}
