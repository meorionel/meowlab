import { db } from "../../db/client";
import type { JwtService } from "../../shared/auth";
import { conflict, unauthorized } from "../../shared/errors";
import { RoomService } from "../rooms/room.service";
import { UserRepository } from "../users/user.repository";

type RegisterInput = {
	email: string;
	password: string;
	username: string;
	nickname: string;
};

type LoginInput = {
	identifier: string;
	password: string;
};

export class AuthService {
	private readonly users = new UserRepository(db);
	private readonly rooms = new RoomService();

	async register(input: RegisterInput) {
		const existingEmail = await this.users.findByEmail(input.email);

		if (existingEmail) {
			throw conflict("Email is already registered");
		}

		const existingUsername = await this.users.findByUsername(input.username);

		if (existingUsername) {
			throw conflict("Username is already registered");
		}

		const passwordHash = await Bun.password.hash(input.password);

		try {
			const result = await db.transaction(async (tx) => {
				return this.users.withClient(tx).createUserWithCat({
					email: input.email,
					username: input.username,
					passwordHash,
					catName: input.nickname,
				});
			});

			return {
				user: {
					id: result.user.id,
					email: result.user.email,
					username: result.user.username,
				},
				cat: result.cat,
			};
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw conflict("Email or username is already registered");
			}

			throw error;
		}
	}

	async login(input: LoginInput, jwt: JwtService) {
		const user = await this.users.findByIdentifier(input.identifier);

		if (!user) {
			throw unauthorized("Invalid credentials");
		}

		const passwordMatches = await Bun.password.verify(input.password, user.passwordHash);

		if (!passwordMatches) {
			throw unauthorized("Invalid credentials");
		}

		const me = await this.rooms.getMe(user.id);
		const token = await jwt.sign({
			sub: user.id,
			username: user.username,
		});

		return {
			token,
			user: {
				id: user.id,
				email: user.email,
				username: user.username,
			},
			cat: me.cat,
			room: me.room,
		};
	}
}

function isUniqueViolation(error: unknown) {
	return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}
