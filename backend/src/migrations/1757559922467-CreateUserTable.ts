import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateUserTable1757559922467 implements MigrationInterface {
    name = 'CreateUserTable1757559922467'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS \`users\` (
                \`id\` varchar(36) NOT NULL,
                \`influxUserId\` varchar(255) NOT NULL,
                \`influxUserName\` varchar(191) NOT NULL,
                \`orgObject\` json NULL,
                \`operationToken\` varchar(255) NOT NULL DEFAULT '',
                \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
                \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
                \`tokenVersion\` int NOT NULL DEFAULT '0',
                UNIQUE INDEX \`IDX_9baf4cf5a713f9c6e400c4c191\` (\`influxUserName\`),
                UNIQUE INDEX \`IDX_8cf27d05dee681e58c4257a102\` (\`influxUserId\`),
                PRIMARY KEY (\`id\`)
            ) ENGINE = InnoDB
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DROP INDEX \`IDX_8cf27d05dee681e58c4257a102\` ON \`users\`
        `);
        await queryRunner.query(`
            DROP INDEX \`IDX_9baf4cf5a713f9c6e400c4c191\` ON \`users\`
        `);
        await queryRunner.query(`
            DROP TABLE \`users\`
        `);
    }

}
