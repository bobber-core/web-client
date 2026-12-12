// import { UiDbStateManager } from '/lib/bobber/service/uiDbStateManager.js';

import core from '/lib/bobber/utils/core.js';

"use strict";

function isFilledStateValue( value ){

	if( core.isNumber( value ) || core.isBoolean( value ) ) return true;

	return core.isFilled( value );

}

export class UiDbStateManager {

	ctr = this;

	db = null;

	pageKey = null;

	cache = new Map(); // Здесь храним всё состояние страницы

	stateObjectCommits = new Map(); // Здесь храним функции сохранения для объектов

	batchQueue = {
		buffer: {
			save: new Map(),
			delete: new Map()
		},
		timer: null,
		delay: 500
	};

	constructor( dbService, pageKey ){

		this.db = dbService;
		this.pageKey = pageKey;

	}

	async hydrate( ids ){

		let { pageKey, cache, db } = this;
		let entityIds;

		if( core.isString( ids ) ){

			entityIds = ids.split( ',' ).map( s => s.trim() );

		} else if( core.isArray( ids ) ){

			entityIds = ids.map( String );

		} else {

			entityIds = [ '' ];

		}

		let rows = await db.send( 'GET_PAGE_UI_STATES', { pageKey, entityIds } );

		for( let row of rows ){

			let { state_key, entity_id, state_value } = row;
			let cacheKey = `${state_key}_${entity_id}`;

			try {

				cache.set( cacheKey, JSON.parse( state_value ) );

			} catch {

				cache.set( cacheKey, state_value );

			}

		}

	}

	get( stateKey, entityId = '', defaultValue = null ){

		let cacheKey = `${stateKey}_${entityId}`;

		if( this.cache.has( cacheKey ) ){

			return this.cache.get( cacheKey );

		}

		return defaultValue;

	}

	set( stateKey, value, entityId = '' ){

		let { pageKey, cache, batchQueue } = this;
		let cacheKey = `${stateKey}_${entityId}`;
		let stateValue;

		if( isFilledStateValue( value ) ){

			cache.set( cacheKey, value );
			stateValue = JSON.stringify( value );

		} else {

			cache.delete( cacheKey );
			stateValue = null;

		}

		batchQueue.buffer.save.set( cacheKey, {
			pageKey,
			stateKey,
			entityId: String( entityId ),
			value: stateValue
		});

		this.debouncedExecuteBatchQueue();

	}

	deleteById( entityId ){

		if( core.isNil( entityId ) || entityId === '' ) return;

		let { pageKey, batchQueue } = this;
		let suffix = `_${entityId}`;

		for( let cacheKey of this.cache.keys() ){

			if( cacheKey.endsWith( suffix ) ){

				this.cache.delete( cacheKey );

			}

		}

		batchQueue.buffer.delete.set( String( entityId ), {
			pageKey,
			entityId: String( entityId )
		});

		this.debouncedExecuteBatchQueue();

	}

	attachUiStatesObject( obj, defaultValue = {} ){

		let key = 'uiStates';

		if( Object.prototype.hasOwnProperty.call( obj, key ) ) return obj[ key ];

		Object.defineProperty( obj, key, {
			value: defaultValue,
			enumerable: true
		});

		return defaultValue;

	}

	attachStateAttr( obj, paths, id = '', defaultValue = null ){

		let { ctr } = this;
		let pathList = core.isString( paths ) ? [ paths ] : paths;

		pathList.forEach( path => {

			let name = path.split( '.' ).at( -1 );
			if( Object.prototype.hasOwnProperty.call( obj, name ) ) return;

			Object.defineProperty( obj, name, {

				get(){

					return ctr.get( path, id, defaultValue );

				},

				set( value ){

					ctr.set( path, value, id );

				},

				enumerable: false

			});

		});

	}

	attachStateObject( obj, path, id = '', defaultValue = null ){

		let { ctr } = this;
		let name = path.split( '.' ).at( -1 );
		if( Object.prototype.hasOwnProperty.call( obj, name ) ) return;

		let data = null;

		Object.defineProperty( obj, name, {

			get(){

				if( !data ){

					data = ctr.get( path, id, defaultValue ) || {};

				}

				return data;

			},

			set( value ){

				data = core.isObject( value ) ? value : ( defaultValue || {} );
				ctr.set( path, data, id );

			},

			enumerable: true,
			configurable: true

		});

		let commitKey = `${path}_${id}`;

		ctr.stateObjectCommits.set( commitKey, () => {

			if( data ){

				ctr.set( path, data, id );

			}

		});

	}

	commitStateObject( path, id = '' ){

		let commitKey = `${path}_${id}`;
		let commitFn = this.stateObjectCommits.get( commitKey );

		if( commitFn ){

			commitFn();

		} else {

			console.warn( `[UiDbStateManager] Функция коммита для пути "${path}" не найдена.` );

		}

	}

	debouncedExecuteBatchQueue(){

		let { db, batchQueue } = this;
		let { buffer } = batchQueue;

		if( batchQueue.timer ){

			clearTimeout( batchQueue.timer );

		}

		batchQueue.timer = setTimeout( async () => {

			batchQueue.timer = null;

			let saveList = Array.from( buffer.save.values() );
			let deleteList = Array.from( buffer.delete.values() );

			buffer.save.clear();
			buffer.delete.clear();

			if( saveList.length + deleteList.length === 0 ) return;

			try {

				await db.send( 'EXECUTE_UI_BATCH', { saveList, deleteList } );

			} catch( error ){

				console.error( '[UiDbStateManager] Ошибка пакетного сохранения состояний:', error );

			}

		}, batchQueue.delay );

	}

}


/* Описание, API

	UiDbStateManager — менеджер персистентных UI-состояний страницы и сущностей в SQLite (DatabaseService),
	с кэшированием в памяти и пакетной (debounced) записью в БД.

	ОСНОВНЫЕ МЕТОДЫ:
	- await uiDbStateManager.hydrate( ids )                          -> Загрузка состояний из БД по списку entityId ('' для страницы)
	- uiDbStateManager.get( stateKey, entityId = '', defaultValue )  -> Синхронное чтение из кэша
	- uiDbStateManager.set( stateKey, value, entityId = '' )         -> Запись в кэш и постановка в пакетную очередь БД
	- uiDbStateManager.deleteById( entityId )                        -> Удаление всех состояний сущности из кэша и БД
	- uiDbStateManager.attachStateAttr( obj, paths, id, default )    -> Привязка реактивных геттеров/сеттеров свойств к объекту
	- uiDbStateManager.attachStateObject( obj, path, id, default )   -> Привязка объекта состояния с ручным commitStateObject()

*/
