
// import SQLiteWhereHelper from '/lib/bobber/control/filterSorting/SQLiteWhereHelper.js';

import filterFields from '/lib/bobber/control/filterSorting/filterFields.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';


function sqlValue( value ){

	 return value === true ? 1 : ( value === false ? 0 : value );

}

function presetSetParseGroupe( groupe, bind ){
	
	if( !groupe ) return '';

	// Вариант 1: Это массив ( либо условие-тройка, либо группа элементов)
	if( Array.isArray( groupe ) ){

		// Проверяем, является ли массив простым условием: [поле, оператор, значение]
		// Важно убедиться, что первый элемент строка (имя поля), а не объект/массив

		if( groupe.length === 3 && typeof groupe[0] === 'string' ){

			let [ field, operator, value ] = groupe;

			let sqlVal = sqlValue( value );

			bind.push( sqlVal );

			return `${field} ${operator} ?`;

		}

		// Иначе это группа условий ( массив массивов или объектов )
		let joiner = ' AND '; // По умолчанию внутри группы всё соединяем через И
		let subExprs = [];

		for( let item of groupe ){

			// Если внутри группы нашли служебный объект управления логикой
			if( item && typeof item === 'object' && '_isGroup' in item ){

				if( item._isGroup === 'OR' ){
					joiner = ' OR ';
				}

				continue; // Пропускаем его, в SQL он не идет

			}

			// Рекурсивно парсим текущий элемент группы

			let res = presetSetParseGroupe( item, bind );

			if(res) subExprs.push( res );

		}

		// Оборачиваем группу в скобки, только если в ней больше одного условия

		if( subExprs.length === 0 ) return '';

		return subExprs.length > 1 ? `(${subExprs.join(joiner)})` : subExprs[0];

	} else

	// Вариант 2: Это обычный объект (например, { isStarted: true, isCompleted: false })
	if( typeof groupe === 'object' && groupe !== null ){

		let objExprs = [];

		for( let [ field, value ] of Object.entries( groupe ) ){

			let sqlVal = sqlValue( value );

			bind.push( sqlVal );

			objExprs.push(`${field} = ?`);

		}

		// Свойства одного объекта всегда соединяются через AND
		if( objExprs.length === 0 ) return '';

		return objExprs.length > 1 ? `(${objExprs.join(' AND ')})` : objExprs[0];

	}

	return '';
	
}



let SQLiteWhereHelper = {

	getSqlOperator(comparison, isSearch = false) {

		if( isSearch ) return 'LIKE';

		// Кастомный маппинг UI-операторов в SQL

		const map = {
			'=': '=',
			'!=': '!=',
			'<': '<',
			'>': '>',
			'<=': '<=',
			'>=': '>='
		};

		return map[comparison] || '=';

	},


	processor( type ){

		let processorName = `processor_${type}`;

		if( typeof this[ processorName ] !== 'function' ){

			processorName = 'processor_default';

		}

		return this[ processorName ];

	},

	processor_search( value, filter, token ){

		// Разбиваем строку поиска по пробелам на отдельные слова и чистим пустые

		let words = value.toString().trim().split(/ /).filter( w => w.length > 0 );

		if( words.length === 0 ) return { sql: '', bind: [] };

		let subConditions = [];

		let bind = [];
		let handlers = {};


		handlers['column'] = () => {

			let wordSqls = [];

			words.forEach( word => {

				wordSqls.push( `CUSTOM_LOWER(${token.column}) LIKE ?` );

				bind.push( `%${word.toLowerCase()}%` );

			});

			subConditions.push( `(${wordSqls.join(' AND ')})` );

		};

		handlers['flat_array'] = () => {

			let wordSqls = [];

			words.forEach( word => {

				wordSqls.push( `EXISTS (SELECT 1 FROM json_each(${token.column}) WHERE CUSTOM_LOWER(value) LIKE ?)` );

				bind.push(`%${word.toLowerCase()}%`);

			});

			subConditions.push( `(${wordSqls.join(' AND ')})` );

		};

		handlers['object'] = () => {

			let wordSqls = [];

			words.forEach( word => {

				let search = `%${word.toLowerCase()}%`;

				if( token.keys.length > 0 ){

					let checks = token.keys.map( k => `CUSTOM_LOWER(json_extract(${token.column}, '$.${k}')) LIKE ?` );

					wordSqls.push( `(${checks.join(' OR ')})` );

					token.keys.forEach(() => bind.push( search ));

				} else {

					wordSqls.push( `CUSTOM_LOWER(CAST(json_extract(${token.column}, '$') AS TEXT)) LIKE ?` );

					bind.push( search );

				}

			});

			subConditions.push( `(${wordSqls.join(' AND ')})` );

		};

		handlers['array_of_objects'] = () => {

			let wordSqls = [];

			words.forEach( word => {

				let search = `%${word.toLowerCase()}%`;

				if( token.keys.length > 0 ){

					let checks = token.keys.map( k => `CUSTOM_LOWER(json_extract(value, '$.${k}')) LIKE ?` );

					wordSqls.push( `EXISTS (SELECT 1 FROM json_each(${token.column}) WHERE ${checks.join(' OR ')})` );

					token.keys.forEach( () => bind.push( search ) );

				} else {

					wordSqls.push( `EXISTS (SELECT 1 FROM json_each(${token.column}) WHERE CUSTOM_LOWER(CAST(value AS TEXT)) LIKE ?)` );

					bind.push( search );

				}

			});

			subConditions.push( `(${wordSqls.join(' AND ')})` );

		};


		handlers?.[ token.structure ]?.();

		let sql = subConditions.length > 0 ? `(${subConditions.join(' OR ')})` : '';

		return { sql, bind };

	},

	processor_default( value, filter, token ){

		let values = Array.isArray(value) ? value : [ value ];

		let op = SQLiteWhereHelper.getSqlOperator( filter.comparison );

		let subSql = [];

		let bind = [];

		let handlers = {};


		handlers['column'] = ( val ) => {

			subSql.push( `${token.column} ${op} ?` );

			bind.push( val );

		};

		handlers['flat_array'] = ( val ) => {

			subSql.push( `EXISTS (SELECT 1 FROM json_each(${token.column}) WHERE value ${op} ?)` );

			bind.push( val );

		};

		handlers['object'] = ( val ) => {

			if( token.keys.length > 0 ){

				let checks = token.keys.map( k => `json_extract(${token.column}, '$.${k}') ${op} ?` );

				subSql.push( `(${checks.join(' OR ')})` );

				token.keys.forEach( () => bind.push( val ) );

			} else {

				// Если ключи объекта не указаны, сравниваем значение целиком

				subSql.push( `json_extract(${token.column}, '$') ${op} ?` );

				bind.push( val );

			}

		};

		handlers['array_of_objects'] = ( val ) => {

			if( token.keys.length > 0 ){

				let checks = token.keys.map( k => `json_extract(value, '$.${k}') ${op} ?` );

				subSql.push( `EXISTS (SELECT 1 FROM json_each(${token.column}) WHERE ${checks.join(' OR ')})` );

				token.keys.forEach( () => bind.push( val ) );

			} else {

				subSql.push( `EXISTS (SELECT 1 FROM json_each(${token.column}) WHERE value ${op} ?)` );

				bind.push( val );

			}

		};


		values.forEach( val => {

			let cleanVal = typeof val === 'string' ? val.trim() : val;

			handlers?.[ token.structure ]?.( cleanVal );

		});


		let sql = subSql.length > 0 ? `(${subSql.join(' OR ')})` : '';

		return { sql, bind };

	},

	processor_presetSet( value, filter) {

		let values = Array.isArray( value ) ? value : [ value ];

		if( values.length === 0) return { sql: '', bind: [] };

		let stateConditions = [];

		let bind = [];


		// Идем по каждому выбранному ID состояния
		values.forEach( id => {

			let item = filter.list?.find( s => s.id === id );

			if( !item || !item.set ) return;

			let condition = presetSetParseGroupe( item.set, bind );

			if( condition ){

				// Гарантируем, что корневое условие пресета будет в скобках
				stateConditions.push( condition.startsWith( '(' ) ? condition : `(${condition})`);

			}

		});

		// Между разными выбранными галочками пресетов на форме всегда железно стоит OR
		let sql = stateConditions.length > 0 ? `(${stateConditions.join(' OR ')})` : '';

		return { sql, bind };

	},


	getConditions( filter, value, bind ){

		let { type, fields, ifFilled } = filter;

		if( filterFields.isEmpty( value ) && ifFilled ) return [];


		let subConditions = [];

		let filterProcessor =  SQLiteWhereHelper.processor( type );

		if( type == 'presetSet' ){

			processResult( filterProcessor( value, filter ) );

		} else

		if( fields ) { // type = search, labelList

			let fieldList = filterFields.parseList( fields );

			fieldList.forEach( rawField => {

				let fieldToken = filterFields.parseToken( rawField.trim() );

				processResult( filterProcessor( value, filter, fieldToken ) );

			});

		}
		
		else{
			
			console.log( `[SQLiteWhereHelper.getConditions] передан неизвестный filter: ${type}` );
			
		}

		function processResult( result ){

			if( result && result.sql ){

				subConditions.push( result.sql );

				bind.push( ...result.bind );

			}

		}

		return subConditions;

	},

	getPresetSetCountsQuery( filter, filters, data, tableName ) {

		let bind = [];

		// 1. Собираем часть SELECT с условной агрегацией (SUM(CASE WHEN ...))
		let selectParts = filter.list.map( item => {

			// Формируем внутреннее SQL-условие для конкретного чипса/пресета.
			// Так как структура item.set идентична обычному фильтру, 
			// мы можем прогнать её через твои же процессоры или сделать для них мини-транслятор:

			let sqlCondition = presetSetParseGroupe( item.set, bind );

			return `SUM(CASE WHEN ${sqlCondition} THEN 1 ELSE 0 END) as [${item.id}]`;

		});

		// 2. Строим WHERE на основе ОСТАЛЬНЫХ фильтров страницы (исключая текущий)
		let whereParts = [];

		filters.items.forEach( item => {

			// Пропускаем текущий фильтр, чтобы он не обрезал сам себя
			if( item.key === filter.key ) return;

			let pathData = `${filters.pathData}.${item.key}`;

			let userValue = valueByPath.get( data, pathData, '' );

			// Если пользователь что-то ввел/выбрал в этом фильтре
			if( userValue !== undefined && userValue !== null && userValue !== '' ){

				// Используем твой родной метод для генерации условий и наполнения bind-массива
				let condition = this.getConditions( item, userValue, bind );

				// << 2026-09-15 Косяпор, если в нутри condition массив он соедениться через запятую
				//if( condition ) whereParts.push( condition );
				if( condition && condition.length ) whereParts.push( ...condition );
				// >> 2026-09-15

			}

		});

		let whereClause = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '';

		let query = `SELECT ${selectParts.join(', ')} FROM ${tableName} ${whereClause}`;

		return { query, bind };

	},

};


export default SQLiteWhereHelper;

/*
	===============================================================================
	МОДУЛЬ: SQLiteWhereHelper (Генератор параметризованных SQL WHERE для SQLite)
	===============================================================================

	Назначение:
	Транслирует конфигурацию фильтров `prop.filters` и пользовательские значения
	в безопасные параметризованные SQL-условия (`?` + массив `bind`) для SQLite / OPFS,
	полностью зеркалируя логику `objectMatchHelper`.

	Особенности генерации SQL:
	- Текстовый поиск (`processor_search`) использует `CUSTOM_LOWER(...) LIKE ?` для регистронезависимого
	  поиска по кириллице и латинице, разбивая запрос на слова через `AND`.
	- Для JSON-полей (`flat_array`, `object`, `array_of_objects`) генерирует запросы с `json_each(...)`
	  и `json_extract(...)`.
	- Булевы значения в `presetSet` приводятся к `1` / `0` (`sqlValue`).

	Публичные методы:
	- `getConditions( filter, value, bind )` — возвращает массив SQL-строк условий для одного фильтра
	  и наполняет переданный массив `bind`.
	- `getPresetSetCountsQuery( filter, filters, data, tableName )` — формирует агрегирующий SQL-запрос
	  `SELECT SUM(CASE WHEN ... THEN 1 ELSE 0 END) as [presetId] FROM tableName WHERE ...`
	  для подсчёта фасетной статистики пресетов с учётом остальных активных фильтров.
*/
