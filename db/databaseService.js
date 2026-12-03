
// import { DatabaseService } from '/lib/bobber/db/databaseService.js';

import cryptoHelper from '/lib/bobber/utils/cryptoHelper.js';


"use strict";

export class DatabaseService extends EventTarget  {

	dbName = null;

	schems = null;

	constructor( options ){

        super(); // Обязательно вызываем конструктор родителя

		let { database, schems } = options;

		this.dbName = database;

		this.schems = schems;

        let callbacks = this.callbacks = new Map();


        //let worker = this.worker = new Worker( `/lib/bobber/db/sqliteWorker.js?dbName=${database}`, { type: 'module' } );
        let worker = this.worker = new Worker( `/lib/bobber/db/sqliteWorker.mjs?dbName=${database}`, { type: 'module' } );

		worker.onmessage = ( event ) => {

			let { type, payload, error, msgId } = event.data;

            if( type === 'DB_CONNECTED' ){

				this.send( 'ATTACH_DB_SCHEMS', { schems } );

            } else

			if( type === 'DB_READY' ){

				this.dispatchEvent( new CustomEvent( 'db-ready' ) );

			} else

            if( msgId && callbacks.has( msgId ) ){

				// Если это ответ на конкретный SQL-запрос, находим его промис и резолвим

				let { resolve, reject } = callbacks.get( msgId );

				callbacks.delete( msgId );

                if( error ){

					reject( new Error( error ) );

				} else {

					resolve( payload );

				}

			}

		};

		worker.onerror = ( error ) => {

			console.error('⛔️ КРИТИЧЕСКАЯ ОШИБКА ВОРКЕРА:', error.message, 'в файле:', error.filename, 'на строке:', error.lineno);

		};

    }

    // Универсальный метод отправки запросов в БД, возвращающий Промис
    send( type, payload = {} ){

		return new Promise( ( resolve, reject ) => {

			let msgId = cryptoHelper.randomUUID(); // Генерируем уникальный ID запроса

			this.callbacks.set( msgId, { resolve, reject } );

			this.worker.postMessage( { type, payload, msgId } );

		});

    }

	// Универсальный метод для пакетного выполнения команд в одной транзакции
	batch( commandList = [] ){

		return new Promise( ( resolve, reject ) => {

			let msgId = cryptoHelper.randomUUID(); // Генерируем уникальный ID для пакета

			this.callbacks.set( msgId, { resolve, reject } );

			this.worker.postMessage( { type: 'RUN_BATCH', payload: { commandList }, msgId } );

		});

	}

}