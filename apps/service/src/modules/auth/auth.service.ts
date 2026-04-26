import { db } from "../../db/client";
import type { JwtService } from "../../shared/auth";
import { RoomService } from "../rooms/room.service";
import { UserRepository } from "../users/user.repository";

export class AuthService {
	private readonly users = new UserRepository(db);
	private readonly rooms = new RoomService();

	async login(username: string, jwt: JwtService) {
		const user = await this.users.createIfMissing(username);
		const me = await this.rooms.getMe(user.id);
		const token = await jwt.sign({
			sub: user.id,
			username: user.username,
		});

		return {
			token,
			user: {
				id: user.id,
				username: user.username,
			},
			cat: me.cat,
			room: me.room,
		};
	}
}
