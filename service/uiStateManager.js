
//import { UiStateManager } from '/lib/bobber/service/uiStateManager.js'; 

"use strict";

function filledStateValue( value ){

	return value
		&& value !== ''
		&& value !== null
		&& value !== undefined
		&& value !== []

}

export class UiStateManager {

	ctr = this;

	db = null;

	pageKey = null;

	cache = new Map(); // Здесь храним всё состояние страницы

	stateObjectCommits = new Map(); // Здесь храним функции сохранения для объектов

	batchQueue = {
		buffer: {
			save: new Map(),
			delete: new Map(),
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

		if( typeof ids == "string" ){

			entityIds = ids.split( ',' ).map( s => s.trim() );

		} else {

			entityIds = [ ...ids.map( String ) ];

		}

		let rows = await db.send( 'GET_PAGE_UI_STATES', { pageKey, entityIds } );

		for( let row of rows){

			let { state_key,  entity_id, state_value } = row;

			let cacheKey = `${state_key}_${entity_id}`;

			try {

				cache.set( cacheKey, JSON.parse( state_value ) )

			} catch(e){

				cache.set( cacheKey, state_value );

			}

		}

	}

	get( stateKey, entityId = '', defaultValue = null ){

		let { cache } = this;

		let cacheKey = `${stateKey}_${entityId}`;

		if( cache.has( cacheKey ) ){

			return cache.get( cacheKey );

		} else {

			return defaultValue;

		}

	}

	set( stateKey, value, entityId = '' ){

		let { pageKey, cache, batchQueue } = this;

		let cacheKey = `${stateKey}_${entityId}`;

		let stateValue;

		if( filledStateValue( value ) ){

			cache.set( cacheKey, value );

			stateValue = JSON.stringify( value );

		} else {

			cache.delete( cacheKey );

			stateValue = value

		}

		batchQueue.buffer.save.set( cacheKey, {
			pageKey, stateKey,
			entityId: String(entityId),
			value: stateValue
		});

		this.debouncedExecuteBatchQueue();

	}

	deleteById( entityId ){

		if( !entityId ) return;

		let { pageKey, batchQueue } = this;

		for( let cacheKey of this.cache.keys() ){

			if( cacheKey.endsWith(`_${entityId}`) ){

				this.cache.delete( cacheKey );

			}

		}

		batchQueue.buffer.delete.set( entityId, {
			pageKey,
			entityId: String(entityId)
		});

		this.debouncedExecuteBatchQueue();

	}

	attachUiStatesObject( obj, defaultValue = {} ){ // Добавляет к объекту свойство для хранения ui состояний

		let key = 'uiStates';

		if( Object.prototype.hasOwnProperty.call( obj, key ) ) return;

		Object.defineProperty( obj, key, {

			value: defaultValue,

			enumerable: true

		});

		return defaultValue;

	}

	attachStateAttr( obj, paths, id, defaultValue = null ){

		let { ctr } = this;

		if( typeof paths == "string" ){

			paths = [ paths ];

		}

		paths.forEach( path => {

			let name = path.split('.').at(-1);

			if( Object.prototype.hasOwnProperty.call( obj, name ) ) return; // Если свойсто определено, то пропускаем

			Object.defineProperty( obj, name, {

				get(){

					return ctr.get( path , id, defaultValue );

				},

				set( value ) {

					ctr.set( path , value, id);

				},

				enumerable: false // Чтобы свойство небыло видно при переборе

			});

		 });

	}

	attachStateObject( obj, path, id, defaultValue = null ){

		let { ctr } = this;

		let name = path.split('.').at(-1);

		if( Object.prototype.hasOwnProperty.call( obj, name ) ) return;

		let data = null; 


		Object.defineProperty( obj, name, {

			get(){

				if( !data ){

					data = ctr.get( path, id, defaultValue ) || {};

				}

				return data;

			},

			set( value ) {

				data = typeof value === 'object' && value !== null ? value : defaultValue || {};

				ctr.set( path, data, id );

			},

			enumerable: true,

			configurable: true

		});

		let commitKey = `${path}_${id || ''}`;

		ctr.stateObjectCommits.set( commitKey, () => {

			if(data){

				ctr.set( path, data, id );

			}

		});

	}

	commitStateObject( path, id ) {

		let commitKey = `${path}_${id}`;

		let commitFn = this.stateObjectCommits.get( commitKey );

		if( commitFn){

			commitFn(); // Вызываем сохранение, оно улетит в дебаунс-очередь

		} else {

			console.warn(`[UiStateManager] Функция коммита для пути "${path}" не найдена.`);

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

			let length = saveList.length + deleteList.length;

			if( length === 0 ) return;

			try{

				await db.send( 'EXECUTE_UI_BATCH', { saveList, deleteList } );

			} catch ( error ) {

				console.error( 'Критическая ошибка пакетного изменения состояний:', error );

			}

		}, batchQueue.delay );

	}

}