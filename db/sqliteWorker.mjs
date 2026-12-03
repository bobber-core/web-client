
// worker = new Worker( '/lib/bobber/db/sqliteWorker.mjs?dbName=todo_app', { type: 'module' } );

// 1. Импортируем официальный ESM модуль SQLite
import sqlite3InitModule from '/lib/sqlite/index.mjs';

let db = null;

let commands = new Map();

async function initDatabase(){

	let dbName = getURLParam( 'dbName' );

	let dbFileName = `${dbName}.db`;

    try{

		const sqlite3 = await sqlite3InitModule({

            print: (...args) => console.log( '🪶 [SQLite]:', ...args ),

            printErr: (...args) => console.error( '❌ [SQLite Error]:', ...args )

        });

		// Проверяем, поддерживает ли браузер OPFS хранилище
        if( 'OpfsDb' in sqlite3.oo1 ) {

			// oo1 (Object-Oriented API) — высокоуровневый удобный интерфейс
            // Создаем или открываем базу данных напрямую в изолированной файловой системе
            db = new sqlite3.oo1.OpfsDb( dbFileName );

			//console.log('SQLite OPFS успешно инициализирован! Файл: todo_app.db');

		} else {

            // Фолбэк на ин-мемори (оперативку), если OPFS заблокирован политиками безопасности
            db = new sqlite3.oo1.DB( dbFileName , 'ct');

			//console.log('Предупреждение: OPFS недоступен. База создана в памяти.');

        }

		// Регистрация кастомных функций
		if( typeof db?.createFunction === 'function' ){

			// Преобразует строку в нижний регистра, нужна для работы с кирилицей, стандартный LOWER не работал
			db.createFunction({ name: 'CUSTOM_LOWER',
				arity: 1, // Указать количество параметров в функции ! получать параметры с 1 индекса
				xFunc: ( serviceParam, ...args ) => {

					// CUSTOM_LOWER( realVal );
					// В первый параметр передаётся какое-то служебное значение
					// Нужное нам значение находится под индексом 1, т.е. 0 в args

					// Забираем значение из args[0], проверяем на null/undefined, 
					// приводим к строке и опускаем в нижний регистр без единой переменной!
					return ( args[0] === null || args[0] === undefined ) ? '' : args[0].toString().toLowerCase();

				}

			});

		}


		db.transactionCounter = 0;


		db.beginTransaction = () => {

			//let { db } = this;

			if( db.transactionCounter == 0 ){

				db.exec( 'BEGIN TRANSACTION;' );

			}

			db.transactionCounter++;

		}

		db.commitTransaction = () => {

			//let { db } = this;

			if( db.transactionCounter == 1 ){

				db.exec( 'COMMIT;' );

			}

			db.transactionCounter--;

		}

		db.backTransaction = () => {

			//let { db } = this;

			if( db.transactionCounter != 0 ){

				db.exec( 'ROLLBACK;' );

			}

			db.transactionCounter = 0;

		}


        self.postMessage( { type: 'DB_CONNECTED' } );

    } catch ( error ) {

        self.postMessage( { type: 'DB_ERROR', error: error.message } );

	}

}

function getURLParam( key ){

	let params = new URLSearchParams( self.location.search );

	let value = params.get( key);

	return value;

}

self.onmessage = async ( event ) => {

    let { type, payload, msgId } = event.data;

    if( !db ){

		let error = 'База данных еще не готова';

		console.error( `💥 Ошибка выполнения SQL [${type}]:`, error );

		self.postMessage( { type: 'ERROR', error , msgId } );

		return;

	}

	let command = commands.get( type );

	if( command ){

		try{

			let result = await command( payload ); // Выполняем команду

			self.postMessage( { ...result, msgId } ); // Отвечаем фронтенду, прокидывая назад msgId для промисов

		}

		catch(  error ){

			console.error( `💥 Ошибка выполнения SQL [${type}]:`, error );

			self.postMessage( { type: 'ERROR', error: error.message, msgId } );

		}

	} else {

		let error = `Неизвестная команда: ${type}`;

		console.error( `💥 Ошибка выполнения SQL:`, error );

		self.postMessage( { type: 'ERROR', error , msgId } );

	}

};


initDatabase(); // Запускаем старт воркера


commands.set( 'ATTACH_DB_SCHEMS', async payload => {

	let { schems = [] } = payload;

    try {

        // Создаем массив промисов для параллельной загрузки всех модулей
        let loadPromises = schems.map( async ( filePath ) => {

            // Динамически импортируем каждый файл схемы
            let { schema } = await import( filePath );

			schema.attachToDbWorker( { db, commands } );

        });

        // Ждем, пока ВСЕ схемы гарантированно загрузятся и накатятся
        await Promise.all( loadPromises );

        // Когда всё готово — шлем заветный DB_READY на фронтенд!
        self.postMessage( { type: 'DB_READY' } );

        return { type: 'ATTACH_DB_SCHEMS_SUCCESS' };

    } catch ( error ) {

        console.error('Ошибка при импорте схем в воркере:', error);

        self.postMessage( { type: 'DB_SCHEMS_ERROR', error: error.message });

        return { type: 'ATTACH_DB_SCHEMS_ERROR', error: error.message };

    }

});

commands.set( 'RUN_BATCH', async payload => { // Пакетное выполнение команд в транзакции

	let { commandList = [] } = payload;

	let results = [];

	let transactionStarted = false; // Флаг для отслеживания, открыли ли мы транзакцию на уровне воркера

	try {

		if( commandList.length === 0 ) {

			return { type: 'BATCH_SUCCESS', payload: [] };

		}

		db.beginTransaction();

		// 2. Бежим строго последовательно по цепочке команд
		for( let command of commandList ){

			let { type, payload: commandPayload } = command;

			let handler = commands.get( type );

			if( !handler ) {

				throw new Error( `[Batch Error]: Неизвестная команда "${type}" внутри пакета.` );

			}

			let result = await handler( commandPayload );

			if( result && result.type === 'ERROR' ) {

				throw new Error( result.error );

			}

			results.push( { type, result } );

		}

		db.commitTransaction();

		return { type: 'BATCH_SUCCESS', payload: results };

	} catch( error ){

		console.error( '💥 КРИТИЧЕСКАЯ ОШИБКА ПАКЕТА, ОТКАТ ТРАНЗАКЦИИ:', error.message );

		db.backTransaction();

		throw error; // Прокидываем ошибку наверх в onmessage воркера, чтобы сработал reject промиса на клиенте

	}

});