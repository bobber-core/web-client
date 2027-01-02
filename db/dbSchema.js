
// import { DbSchema } from '/lib/bobber/db/dbSchema.js';

import core from '/lib/bobber/utils/core.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import SQLiteWhereHelper from '/lib/bobber/control/filterSorting/SQLiteWhereHelper.js';



"use strict";

export class DbSchema{

	db = null;

	commands = new Map();

	attachToDbWorker( worker ){

		let db = this.db = worker.db;

		this.migrations();

		for( let [ type, handler ] of this.commands ) {

			worker.commands.set( type, handler.bind( this ) );

		}

	}

	get dbProxy(){

		if( this._dbProxy ){

			return this._dbProxy;

		} else {

			let schema = this;

			this._dbProxy = new Proxy( {}, {

				get( target, prop ){

				   let { db } = schema;

					if( !db ) {

						throw new Error(`Попытка вызвать свойство или метод .${prop}() до инициализации базы данных!`);

					}

					let value = db[ prop ];

					if( core.isFunction( value ) ){

						return ( ...args ) => value.apply( db, args );

				   } else {

						return value;

				   }

				},

				set( target, prop, value ){

					let { db } = schema;

					if( !db ){

						throw new Error( `Попытка записать свойство .${prop} до инициализации базы данных!` );

					}

					db[ prop ] = value;

					return true;

				 }

		   });

		   return this._dbProxy;

		}

	}


	async execCommand( type, payload ){

		let command = this.commands.get( type );

		if( command ){

			let result = await command( payload );

			return result;

		} else {

			let error = `Неизвестная команда: ${type}`;

			console.error( `💥 Ошибка выполнения SQL:`, error );

			return { type: 'ERROR', error };

		}

	}


	buildFilterConditions( config = {}, data = {} ) {

		let conditions = [];

		let bind = [];

		let { filters = {} } = config;

		filters.items ??= [];

		let states = valueByPath.get( data, filters.pathData, {} );

		for( let filter of filters.items ){

			let { value, use } = states?.[ filter.key ] ?? {};

			if( !use ) continue;

			let subConditions = SQLiteWhereHelper.getConditions( filter, value, bind );

			if( subConditions.length > 0 ){

				conditions.push( `(${subConditions.join(' OR ')})` );

			}

		}

		let whereClause = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';

		return { whereClause, bind };

	}

	buildFilterFacetsQueries( filters, data, tableName ){

		// Заполняет количество элементов подходящих под условия перечисленных фильтров

		let filterQueries = {};

		let states = valueByPath.get( data, filters.pathData, {} );

		for( let filter of filters.items ){

			if( filter.type != 'presetSet' ) continue;

			if( !!filter.useChips !== true ) continue;

			let { value, use } = states?.[ filter.key ] ?? {};

			if( !use ) continue;

			let hasActiveChips = Array.isArray( value ) ? value.length > 0 : !!value;

			if( !hasActiveChips ) continue;

			let queryBind = SQLiteWhereHelper.getPresetSetCountsQuery( filter, filters, data, tableName );

			filterQueries[ filter.key ] = queryBind;

		}

		return filterQueries;

	}

}