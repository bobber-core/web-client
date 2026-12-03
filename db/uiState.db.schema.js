
// '/lib/bobber/db/uiState.db.schema'; 

import { DbSchema } from '/lib/bobber/db/dbSchema.js';

"use strict";

class UiStateDbSchema extends DbSchema {}

let tableName = 'ui_states';

let schema = new UiStateDbSchema();

let { dbProxy: db, commands } = schema;


schema.migrations = () => {

	// 1. Создаём базовые таблицы
	db.exec(`

		CREATE TABLE IF NOT EXISTS ui_states_migrations (
			version INTEGER PRIMARY KEY
		) STRICT;

		CREATE TABLE IF NOT EXISTS ui_states (
			page_key TEXT NOT NULL,
			state_key TEXT NOT NULL,
			entity_id TEXT DEFAULT '',
			state_value TEXT NOT NULL,
			updated_at INTEGER NOT NULL,
			PRIMARY KEY (page_key, state_key, entity_id)
		) STRICT;

		CREATE INDEX IF NOT EXISTS idx_ui_states_lookup ON ui_states (page_key);

	`);

	// 2. Текущая версия миграции

	let res = db.selectObject( 'SELECT MAX(version) as version FROM ui_states_migrations' );

	let currentVersion = res?.version ?? 0;

	// 3. Описание миграции по версиям

	// Миграция №1: Перевод updated_at с INTEGER на TEXT (ISO-строки) с сохранением STRICT и индексов
	if( currentVersion < 1 ){

		db.beginTransaction();

		try {

			// А. Создаем временную таблицу с правильным типом TEXT и сохранением STRICT-режима
			db.exec(`

				CREATE TABLE IF NOT EXISTS ui_states_v1_backup (
					page_key TEXT NOT NULL,
					state_key TEXT NOT NULL,
					entity_id TEXT DEFAULT '',
					state_value TEXT NOT NULL,
					updated_at TEXT NOT NULL, -- 🔥 Перевели в TEXT
					PRIMARY KEY (page_key, state_key, entity_id)
				) STRICT;

			`);

			// Б. Переливаем данные из старой таблицы в новую.
			// Конвертируем старые миллисекунды INTEGER в ISO-строку UTC формата TEXT
			db.exec(`

				INSERT INTO ui_states_v1_backup (page_key, state_key, entity_id, state_value, updated_at)

				SELECT 
					page_key,
					state_key,
					entity_id,
					state_value,
					IFNULL(datetime(updated_at / 1000, 'unixepoch') || '.000Z', datetime('now') || '.000Z')
				FROM ui_states;

			`);

			// В. Сносим старую таблицу
			db.exec(`DROP TABLE ui_states;`);

			// Г. Переименовываем бэкапную таблицу на её законное место
			db.exec(`ALTER TABLE ui_states_v1_backup RENAME TO ui_states;`);

			// Д. ВОЗВРАЩАЕМ ИНДЕКСЫ! Восстанавливаем снесённый индекс для быстрой выборки страниц
			db.exec(`CREATE INDEX IF NOT EXISTS idx_ui_states_lookup ON ui_states (page_key);`);

			// Е. Фиксируем версию миграции в базе. Ставим честную единицу!
			db.exec(`INSERT OR REPLACE INTO ui_states_migrations (version) VALUES (1);`);

			db.commitTransaction();

			console.log('🗿 [Миграция #1] Таблица ui_states переведена на ISO TEXT. Индексы восстановлены.');

			currentVersion = 1;

		} catch ( error ) {

			db.backTransaction();

			console.error(' Критическая ошибка при выполнении миграции #1:', error);

			throw error; // Бросаем дальше, чтобы воркер знал о проблеме

		}

	}

	// Миграция №1: Пример на будущее
	if (currentVersion < 2){

		// Пример: в версии 2 решили добавить колонку 'device_type' для разделения мобилка/десктоп
		// db.exec(`

		//	ALTER TABLE ui_states ADD COLUMN device_type TEXT DEFAULT "desktop";

		//	INSERT OR REPLACE INTO ui_states_migrations (version) VALUES (1);

		//`);

	}

};


commands.set( 'GET_PAGE_UI_STATES', payload => {

	let { pageKey, entityIds } = payload;

	let placeholders = entityIds.map( () => '?' ).join(',');


	let sql = `

		SELECT
			state_key,
			entity_id,
			state_value

		FROM
			ui_states 
		WHERE
			page_key = ?
				AND entity_id IN ( ${placeholders} )

	`;


	let bind = [ pageKey, ...entityIds ];

	let rows = db.selectObjects( sql, bind );
	
	return { type: 'PAGE_UI_STATES_VALUE', payload: rows };

});

commands.set( 'EXECUTE_UI_BATCH', async payload => {

	let { saveList, deleteList } = payload;

	db.beginTransaction();

	try {

		// 1. Пакетно пишем/удаляем пустые стейты через штатный сейвер
		if( saveList && saveList.length > 0 ) {

			await schema.execCommand( 'SAVE_UI_STATES', { list: saveList } );

		}

		// 2. Уничтожаем мегалиты через твой универсальный швейцарский нож!
		if( deleteList && deleteList.length > 0 ){

			await schema.execCommand( 'DELETE_UI_STATE', { list: deleteList } );

		}

		db.commitTransaction();

		return { type: 'BATCH_EXECUTED' };

	} catch ( error ) {

		db.backTransaction();

		console.error('Критический сбой пакетной записи состояний:', error);

		return { type: 'ERROR', error: error.message };

	}

});

commands.set( 'SAVE_UI_STATES', payload => {

	let { list } = payload; // list: [{ pageKey, stateKey, entityId, value }, ...]

	if( !list || !list.length ) return { type: 'UI_STATES_SAVED' };

	db.beginTransaction();

	try {

		for( let item of list ){

			let { pageKey, stateKey, entityId, value } = item;

			// Используем твою функцию валидации filledStateValue

			if( filledStateValue( value ) ){

				let sql = `

					INSERT OR REPLACE

						INTO ui_states 

						( page_key, state_key, entity_id, state_value, updated_at )

					VALUES

						(?, ?, ?, ?, ?)

				`;

				let bind = [ pageKey, stateKey, entityId, value, new Date().toISOString() ];

				db.exec( { sql, bind } );

			} else {

				// Если значение пустое — сносим запись в рамках той же транзакции

				let sql = `

					DELETE

						FROM ui_states

					WHERE
						page_key = ? AND
						state_key = ? AND
						entity_id = ?

				`;

				let bind = [ pageKey, stateKey, entityId ];

				db.exec( { sql, bind } );

			}

		}

		db.commitTransaction();

		return { type: 'UI_STATES_SAVED' };

	} catch ( error ) {

		db.backTransaction();

		console.error('Ошибка при пакетном сохранении состояний:', { list, error } );

		return { type: 'ERROR', error: error.message };

	}

});

commands.set( 'DELETE_UI_STATE', payload => {

	let { list } = payload; // list: [{ pageKey, stateKey, entityId, value }, ...]

	if( !list || !list.length ) return { type: 'UI_STATES_DELETED' };

	db.beginTransaction();

	try {

		let requiredFields = new Set();
		requiredFields.add( 'pageKey' );

		for( let item of list ){

			let bind = [];

			let conditions = [];

			requiredFields.forEach( field => {

				fixField( field );

			});

			for( let [ field ] of Object.entries( item ) ){

				if( requiredFields.has( field ) ) continue;

				fixField( field );

			}

			function fixField( field ){

				bind.push( item[ field ] );

				conditions.push( `${sqlFieldsName[ field ]} = ?` );

			}

			if( conditions.length < 2 ){

				console.error('Ошибка при пакетном удалении состояний:', { item, error: 'Неверный набор полей' } );

				continue;

			}


			let sql = `

				DELETE FROM
					ui_states

				WHERE
					${conditions.join( ' AND ' )}

			`;

			db.exec( { sql, bind } );

		}

		db.commitTransaction();

		return { type: 'UI_STATES_DELETED' };


	} catch ( error ) {

		db.backTransaction();

		console.error('Ошибка при пакетном удалении состояний:', { list, error } );

		return { type: 'ERROR', error: error.message };

	}

});


function filledStateValue( value ){

	return value
		&& value !== '""'
		&& value !== 'null'
		&& value !== 'undefined'

}

let sqlFieldsName = {

	pageKey: 'page_key',
	stateKey: 'state_key',
	entityId: 'entity_id',
	stateValue: 'state_value',
	updatedAt: 'updated_at',

};

export { schema };