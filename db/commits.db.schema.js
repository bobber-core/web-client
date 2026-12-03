
// '/lib/bobber/db/commits.db.schema.js'

import { DbSchema } from '/lib/bobber/db/dbSchema.js';

"use strict";

class CommitsDbSchema extends DbSchema {}

let tableName = 'commits';

let schema = new CommitsDbSchema();

let { dbProxy: db, commands } = schema;

schema.migrations = () => {

	// 1. Создаём базовые таблицы
	db.exec(`

		--DROP TABLE IF EXISTS commits;
		--DROP TABLE IF EXISTS commits_authors;
		--DROP TABLE IF EXISTS commits_migrations;


		-- 1. Таблица миграций схемы
		CREATE TABLE IF NOT EXISTS commits_migrations (
			version INTEGER PRIMARY KEY
		) STRICT;

		--INSERT OR REPLACE INTO commits_migrations (version) VALUES (0);


		-- 2. НОВАЯ ТАБЛИЦА: Авторы коммитов
		CREATE TABLE IF NOT EXISTS commits_authors (
			id TEXT PRIMARY KEY,            -- Уникальный ID коммита (UUID)
			email TEXT NOT NULL,            -- email пользователя
			name TEXT NOT NULL,             -- Имя пользователя
			device TEXT NOT NULL,           -- Имя устройства
			updated_at INTEGER NOT NULL     -- Метка времени изменения профиля
		) STRICT;


		-- 3. ТАБЛИЦА: Коммиты (с привязкой к автору)
		CREATE TABLE IF NOT EXISTS commits (
			id TEXT PRIMARY KEY,            -- Уникальный ID коммита (UUID)
			table_name TEXT NOT NULL,       -- К какой таблице относится
			entity_id TEXT NOT NULL,        -- ID самой сущности
			type INTEGER DEFAULT 1,         -- 0 = Слепок начальной версии, 1 = Дифф
			parents TEXT DEFAULT '[]',      -- JSON-массив ID предыдущих коммитов
			author TEXT NOT NULL,           -- Автор коммита, UUID -> commits_authors
			created_at INTEGER NOT NULL,    -- Метка времени на клиенте
			diff TEXT DEFAULT NULL,         -- JSON-строка изменения
			snapshot TEXT DEFAULT NULL      -- JSON-строка полный слепок
		) STRICT;

		-- 4. ИНДЕКСЫ
		-- Для быстрой выборки истории конкретной сущности
		CREATE INDEX IF NOT EXISTS idx_commits_entity ON commits ( table_name, entity_id );


		-- Для поиска коммитов автора при очистке "сирот"
		CREATE INDEX IF NOT EXISTS idx_commits_author ON commits ( author );

  `);

	// 2. Текущая версия миграции

	let res = db.selectObject( `SELECT MAX(version) as version FROM ${tableName}_migrations` );

	let currentVersion = res?.version ?? 0;

	/* Миграция №1: Добавление колонки snapshot
	if( currentVersion < 1 ){

		db.exec(`

			-- 1. Добавляем новую колонку snapshot для полного снимка
			ALTER TABLE commits ADD COLUMN snapshot TEXT DEFAULT NULL;

			-- 2. Фиксируем успешное выполнение миграции
			INSERT OR REPLACE INTO ${tableName}_migrations (version) VALUES (1);

		`);

		currentVersion = 1;

	}
	*/

};


commands.set( 'SAVE_COMMIT_AUTHORS',  payload => {

	let { authors = [] } = payload;

	try {

		db.beginTransaction();

		let sql = `

			INSERT INTO commits_authors

				( id, email, name, device, updated_at )\

			VALUES

				( ?, ?, ?, ?, ? )

			ON CONFLICT( id ) DO UPDATE SET

				email = excluded.email,
				name = excluded.name,
				device = excluded.device,
				updated_at = excluded.updated_at

			WHERE excluded.updated_at > commits_authors.updated_at;

		`;

		for ( let author of authors ) {

			let { id, email, name, device, updatedAt } = author;

			let bind = [
				id,
				email,
				name,
				device,
				updatedAt ? updatedAt : Date.now()
			];

			db.exec( { sql, bind } );

		}

		db.commitTransaction();

		return { type: 'AUTHORS_SAVED', count: authors.length };

	} catch ( error ) {

		db.backTransaction();

		console.error( "💥 Ошибка при записи данных автора:", error );

		return { type: 'AUTHORS_SAVED_ERROR', error: error.message };

	}

});

commands.set( 'SAVE_COMMITS',  payload => {

	let { commits = [] } = payload;

	if( !commits.length ){

		return { type: 'COMMITS_SAVED', count: 0 };

	}

	try {

		db.beginTransaction();

		let sql = `

			INSERT INTO commits

				( id, table_name, entity_id, type, parents, author, created_at, diff, snapshot )

			VALUES

				( ?, ?, ?, ?, ?, ?, ?, ?, ? )

			ON CONFLICT( id ) DO NOTHING;

		`;

		for( let commit of commits ){

			let { id, tableName, entityId, type, parents, author, createdAt, diff = null, snapshot = null } = commit;

			let bind = [
				id,
				tableName,
				entityId,
				type,
				JSON.stringify( parents || [] ),
				typeof author == 'string' ? author : author?.id, 
				createdAt,
				diff ? JSON.stringify( diff ) : null, 
				snapshot ? JSON.stringify( snapshot ) : null 
			];

			db.exec( { sql, bind } );

		}

		db.commitTransaction();

		return { type: 'COMMITS_SAVED', count: commits.length };

	} catch ( error ) {

		db.backTransaction();

		console.error( "💥 Ошибка при сохранении коммитов:", error );

		return { type: 'COMMITS_SAVED_ERROR', error: error.message };

	}

});

commands.set( 'DELETE_COMMIT', payload => {

	db.exec({

		sql: 'DELETE FROM commits WHERE id = ?',

		bind: [ payload.id ]

	});

	return { type: 'COMMIT_DELETED' };

});

commands.set( 'DELETE_ENTITY_COMMITS', payload => {

	let { tableName, entityId } = payload;

	let command = commands.get( 'DELETE_ENTITIES_COMMITS' );

	command( { tableName, entityIds: entityId ? [ entityId ] : [] } );

	return { type: 'ENTITY_COMMITS_DELETED' };

});

commands.set( 'DELETE_ENTITIES_COMMITS', payload => {

	let { tableName, entityIds = [] } = payload;

	if( !Array.isArray( entityIds ) || entityIds.length === 0 ){

		return { type: 'ENTITIES_COMMITS_DELETED' };

	}

	let placeholders = entityIds.map( () => '?' ).join( ', ' );

	let sql = `DELETE FROM commits WHERE table_name = ? AND entity_id IN (${placeholders})`;

	db.exec({

		sql,

		bind: [ tableName, ...entityIds ]

	});

	return { type: 'ENTITIES_COMMITS_DELETED' };

});


commands.set( 'CLEAR_ENTITY_DIFF_SNAPSHOT', payload => {

	// Удаляет ранее сохранённые блуждающий snapshot из комитов

	let { tableName, entityId, excludeCommitId = null } = payload;

	let sql = `

		UPDATE commits

			SET snapshot = NULL

		WHERE table_name = ?
			AND entity_id = ?
			AND type = 1
			AND id <> ?

	`;

	let bind = [
		tableName,
		entityId,
		excludeCommitId
	];

	db.exec( { sql, bind } );

	return { type: 'ENTITY_DIFF_SNAPSHOT_CLEARED' };

});

commands.set( 'GET_ENTITIES_COMMITS', payload => {

	let { tableName, entityIds = [], forExport = false } = payload;

	let placeholders = entityIds.map( () => '?' ).join( ', ' );

	let entities = {};

	let authors = {};

	if( placeholders ){

		let sql = `

			SELECT

				c.id,
				c.table_name,
				c.entity_id,
				c.type,
				c.parents,
				c.created_at,
				c.diff,
				c.snapshot,

				c.author AS author_id, 

				CASE 
					WHEN ca.id IS NOT NULL THEN 
						json_object(
							'id', ca.id,
							'email', ca.email,
							'name', ca.name,
							'device', ca.device,
							'updatedAt', ca.updated_at
						)
					ELSE NULL 
				END as author_json

			FROM commits c
				LEFT JOIN commits_authors ca ON c.author = ca.id

			WHERE
				c.table_name = ?
					AND c.entity_id IN (${placeholders})

			ORDER BY

				c.entity_id, c.created_at ASC

		`;


		let bind = [
			tableName,
			...entityIds
		];

		let rawRows = db.selectObjects( sql, bind );

		for( let rawRow of rawRows ){

			let commit = hydrateRawRow( rawRow, forExport );

			if( forExport ){

				let { id } = commit.author;

				authors[ id ] ??= commit.author;

				commit.author = id;

			}

			let { entityId } = commit;

			entities[ entityId ] ??= { commits: [] };

			entities[ entityId ].commits.push( commit );

		}

	}

	return { type: 'ENTITIES_COMMITS', payload: { entities, authors } };

});




function unknownAuthor( author_id ){

	return {
		id: author_id,
		name: 'Анонимный автор',
		email: '-',
		device: '-',
		updatedAt: 0
	}

}

function hydrateRawRow( rawRow, forExport ){

	let { id, table_name, entity_id, type, parents, author_id, author_json, created_at, diff, snapshot } = rawRow;

	let author = author_json 
			? JSON.parse( author_json ) 
			: unknownAuthor( author_id );

	let row = {
		id,
		tableName: table_name,
		entityId: entity_id,
		type: type,
		parents: JSON.parse( parents ),
		author: author,
		createdAt: created_at
	};

	if( !forExport || forExport && type === 0 ){

		row.snapshot = JSON.parse( snapshot );

	}

	if( !forExport || forExport && type === 1 ){

		row.diff = JSON.parse( diff );

	}

	return row;

}


export { schema };
