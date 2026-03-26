import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from "typeorm";
import { Folder } from "./Folder";
import { Query } from "./Query";

export interface OrgObject {
  orgId: string;
  orgName: string;
}

@Entity({ name: "users" })
@Index("uq_influx_user_id", ["influxUserId"], { unique: true })
@Index("uq_influx_user_name", ["influxUserName"], { unique: true })
export class User {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ name: "influx_user_id", type: "varchar", length: 255 })
  influxUserId!: string;

  @Column({ name: "influx_user_name", type: "varchar", length: 191 })
  influxUserName!: string;

  @Column({ name: "org_object", type: "json", nullable: true })
  orgObject: OrgObject | null = null;

  @Column({ name: "operation_token", type: "varchar", length: 255, default: "" })
  operationToken!: string;

  @Column({ name: "token_version", type: "int", default: 0 })
  tokenVersion!: number;

  @OneToMany(() => Folder, (f) => f.owner)
  folders!: Folder[];

  @OneToMany(() => Query, (q) => q.owner)
  queries!: Query[];

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
