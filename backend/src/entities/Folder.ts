import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
  Unique,
} from "typeorm";
import { User } from "./User";
import { Query } from "./Query";

@Entity({ name: "folders", engine: "InnoDB" })
@Index("idx_owner_parent_sort", ["ownerId", "parentId", "sortOrder"])
@Unique("uq_sibling_name", ["ownerId", "parentId", "name"])
export class Folder {

  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 191 })
  name!: string;

  @Column({ type: "boolean", name: "is_root", default: false })
  isRoot!: boolean;


  // @Column({
  //   name: "root_owner",
  //   type: "varchar",
  //   length: 36,
  //   nullable: true,
  //   asExpression: "CASE WHEN `is_root` THEN `owner_id` ELSE NULL END",
  //   generatedType: "STORED",
  // })
  // @Index("uq_owner_root_singleton", { unique: true })
  // rootOwner!: string | null;

  @Column({ name: "root_owner", type: "varchar", length: 36, nullable: true })
  @Index("uq_owner_root_singleton", { unique: true })
  rootOwner!: string | null;

  @Column({ name: "owner_id", type: "varchar", length: 36 })
  ownerId!: string;

  @ManyToOne(() => User, (u) => u.folders, {
    onDelete: "CASCADE",
    onUpdate: "NO ACTION",
  })
  @JoinColumn({ name: "owner_id", referencedColumnName: "id" })
  owner!: User;

  @Column({ name: "parent_id", type: "varchar", length: 36, nullable: true })
  parentId!: string | null;

  @ManyToOne(() => Folder, (f) => f.children, {
    onDelete: "CASCADE",
    onUpdate: "NO ACTION",
  })
  @JoinColumn({ name: "parent_id", referencedColumnName: "id" })
  parent!: Folder | null;

  @OneToMany(() => Folder, (f) => f.parent)
  children!: Folder[];

  @OneToMany(() => Query, (q) => q.folder)
  queries!: Query[];

  @Column({ name: "sort_order", type: "int", default: 0 })
  sortOrder!: number;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
