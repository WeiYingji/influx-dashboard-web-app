import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
  BeforeInsert,
} from "typeorm";
import { Folder } from "./Folder";
import { User } from "./User";

@Entity({ name: "queries", engine: "InnoDB" })
@Index("idx_owner_folder_created", ["ownerId", "folderId", "createdAt"])
export class Query {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 191 })
  name!: string;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ type: "longtext" })
  sql!: string;

  
  @Column({ name: "params", type: "json", nullable: false })
  params!: Record<string, unknown>;

  @Column({ name: "owner_id", type: "varchar", length: 36 })
  ownerId!: string;

  @ManyToOne(() => User, (u) => u.queries, {
    onDelete: "CASCADE",
    onUpdate: "NO ACTION",
  })
  @JoinColumn({ name: "owner_id", referencedColumnName: "id" })
  owner!: User;

  @Column({ name: "folder_id", type: "varchar", length: 36 })
  folderId!: string;

  @ManyToOne(() => Folder, (f) => f.queries, {
    onDelete: "CASCADE",
    onUpdate: "NO ACTION",
  })
  @JoinColumn({ name: "folder_id", referencedColumnName: "id" })
  folder!: Folder;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;

  @BeforeInsert()
  ensureParams(): void {
    if (this.params == null) this.params = {};
  }
}
