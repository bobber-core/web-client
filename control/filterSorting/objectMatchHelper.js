
// import objectMatchHelper from '/lib/bobber/control/filterSorting/objectMatchHelper.js';

import filterFields from '/lib/bobber/control/filterSorting/filterFields.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';


function compareValues( rawVal1, rawVal2, operator = '=') {

	let val1 = typeof rawVal1 === 'string' ? rawVal1.trim() : rawVal1;

	let val2 = typeof rawVal2 === 'string' ? rawVal2.trim() : rawVal2;


	if( typeof val1 === 'boolean' && ( val2 === 0 || val2 === 1 ) ){

		val2 = !!val2;

	}

	if( typeof val2 === 'boolean' && ( val1 === 0 || val1 === 1 ) ){

		val1 = !!val1;

	}

	switch ( operator ){
		case '!=': return val1 != val2;
		case '<':  return val1  < val2;
		case '>':  return val1  > val2;
		case '<=': return val1 <= val2;
		case '>=': return val1 >= val2;
		case '=':
		default:   return val1 == val2;
	}

}


let objectMatchHelper = {

    processor( type ){

		let processorName = `processor_${type}`;

		if( typeof this[processorName] !== 'function' ){

			processorName = 'processor_default';

        }

        return this[ processorName ];

    },

    // 1. Процессор текстового поиска (type: 'search')
    processor_search( obj, filterValue, filter, token ){

		let elemValue = obj[ token.column ];

		let words = filterValue.toString().trim().split(/ /).filter(w => w.length > 0);

        if( words.length === 0 ) return true;


		let handlers = {};

		handlers['column'] = ( value ) => {

			let str = (value ?? '').toString().toLowerCase();

			return words.every( word => str.includes( word.toLowerCase() ) );

		};

		handlers['flat_array'] = ( value ) => {

			if( !Array.isArray( value ) ) return false;

			return value.some( val => handlers.column( val ) );

		};

		handlers['object'] = ( value ) => {

			if( typeof value !== 'object' || value === null ) return false;

			if( token.keys.length > 0 ){

				return token.keys.some( k => handlers.column( value[ k ] ) );

			}

			return Object.values(value).some(val => handlers.column(val));

		};

		handlers['array_of_objects'] = ( value ) => {

			if( !Array.isArray( value ) ) return false;

			return value.some( obj => handlers.object( obj ) );

		};


        return !!handlers[ token.structure ]?.( elemValue );

    },

    // 2. Дефолтный процессор сравнения (type: 'labelList' и обычные сравнения)
	processor_default( obj, filterValue, filter, token ) {

		let elemValue = obj[ token.column ];

		let filterValues = Array.isArray( filterValue ) ? filterValue : [ filterValue ];


		let handlers = {};

		handlers['column'] = (value) => {

			return filterValues.some( val => compareValues( value, val, filter.comparison ) );

		};

		handlers['flat_array'] = (value) => {

			if( !Array.isArray( value ) ) return false;

			return value.some( val => handlers.column( val ) );

		};

		handlers['object'] = (value) => {

			if( typeof value !== 'object' || value === null ) return false;

			if( token.keys.length > 0 ){

				return token.keys.some( k => handlers.column( value[k] ) );

			}

			return Object.values( value ).some( val => handlers.column( val ) );

		};

		handlers['array_of_objects'] = (value) => {

			if( !Array.isArray( value ) ) return false;

			return value.some( obj => handlers.object( obj ) );

		};


        return !!handlers[token.structure]?.( elemValue );

    },

    // 3. Процессор пресетов со сложной логикой AND/OR групп (type: 'presetSet')
    processor_presetSet( elem, filterValue, filter ){

		let values = Array.isArray( filterValue ) ? filterValue : [ filterValue ];

		if( values.length === 0 ) return true;

        // Внутренний рекурсивный парсер структуры условий пресета
        function parseGroup( group ){

			if( !group ) return true;

            // Вариант А: Тройка [поле, вид сравнения, значение] или Массив подгрупп
            if( Array.isArray( group ) ){

				if( group.length === 3 && typeof group[0] === 'string' ){

                    let [ field, comparison, val ] = group;

					let value = elem[ field ];

                    return compareValues( value, val, comparison );

                }

                // Группа условий (по дефолту AND, если нет флага _isGroup: 'OR')
                let isOrGroup = group.some( item =>

					item && typeof item === 'object' && item._isGroup === 'OR'

				);

				let subItems = group.filter( item =>

					!( item && typeof item === 'object' && '_isGroup' in item )

				);

                if( isOrGroup ){

					return subItems.some( item => parseGroup( item ) );

                } else {

                    return subItems.every( item => parseGroup( item ) );

				}

            }

            // Вариант Б: Плоский объект условий (все через AND)
            if( typeof group === 'object' && group !== null ){

				return Object.entries( group ).every( ( [ field, val ] ) => {

					let value = elem[ field ];

                    return compareValues( value, val );

                });

            }

            return true;

        }

        // Логика чекбоксов на UI: если выбрано несколько пресетов, то между ними связь OR
        return values.some( id => {

			let item = filter.list?.find( s => s.id === id );

            if (!item || !item.set) return false;

            return parseGroup( item.set );

        });

    },


	isFilterMatch( filter, value, obj ){ // Проверяет один фильтр

		let { type, fields, ifFilled } = filter;

		if( filterFields.isEmpty( value ) && ifFilled ) return true;


		let filterProcessor = objectMatchHelper.processor( type );

		if( type === 'presetSet' ){

			return filterProcessor( obj, value, filter );

		} else

		// Текстовые поиски и списки обрабатывают поля через fields
		if( fields){

			let fieldList = filterFields.parseList( fields );

			// Если полей несколько (через запятую) — ищем совпадение хотя бы в одном (OR)
			return fieldList.some( rawField => {

				let token = filterFields.parseToken( rawField.trim() );

				return filterProcessor( obj, value, filter, token );

			});

		}

		else {

			console.log( `[objectMatchHelper.isFilterMatch] передан неизвестный filter: ${type}` );

			return true;

		}

	},

	isFilterListMatch( filters, data, obj ){ // Проверяет

		let filterItems = filters.items ?? [];

		let states = valueByPath.get( data, filters.pathData, {} );

		return filterItems.every( filter => {

			let { value, use } = states?.[ filter.key ] ?? {};

			if( !use ) return true;

			return this.isFilterMatch( filter, value, obj );

		});

	},


	getStatsFilterFacets( filter, filters, data, list = [] ){

		if( filter.type == 'presetSet' ){

			if( !!filter.useChips !== true ) return undefined;

			let states = valueByPath.get( data, filters.pathData, {} );

			let { value, use } = states?.[ filter.key ] ?? {};

			if( !use ) return undefined;

			let hasActiveChips = Array.isArray( value ) ? value.length > 0 : !!value;

			if( !hasActiveChips ) return undefined;

			let facets = {};

			let otherFilters = {
				pathData: filters.pathData,
				items: filters.items.filter( s => s.key !== filter.key )
			};

			for( let preset of filter.list ){ // Обход предустановленных значений

				let countMatches = list.reduce( ( count, elem ) => {

					if( this.isFilterListMatch( otherFilters, data, elem ) ){

						if( this.isFilterMatch( filter, preset.id, elem ) ){

							count++;

						}

					}

					return count;

				}, 0 );

				facets[ preset.id ] = countMatches;

			}

			return facets;

		}

	}


};


export default objectMatchHelper;

/*
	===============================================================================
	МОДУЛЬ: objectMatchHelper (Движок фильтрации объектов в памяти)
	===============================================================================

	Назначение:
	Проверяет соответствие JS-объектов (сущностей из памяти, например `project` или `task`)
	конфигурации фильтров `prop.filters` и текущим состояниям в `opts`. Также рассчитывает
	фасетные счётчики (`getStatsFilterFacets`) для пресетов `presetSet`.

	Формат хранения состояний (`filters.pathData`):
	`{ [filterKey]: { value: any, use: boolean } }`
	- Фильтры с `use !== true` (отключённые или не заданные) пропускаются при проверке
	  `isFilterListMatch` и расчёте фасетов `getStatsFilterFacets` без потери сохранённого `value`.

	Поддерживаемые типы фильтров (`filter.type`):
	1. `search` (`processor_search`):
	   - Разбивает строку поиска по пробелам на слова.
	   - Требует вхождения ВСЕХ слов (AND) без учёта регистра внутри одного значения.
	   - По нескольким полям в `fields` работает по логике OR.
	2. `labelList` и базовые сравнения (`processor_default`):
	   - Сравнивает значение поля с выбранным значением / массивом значений (логика OR между значениями).
	   - Поддерживает операторы `filter.comparison`: `'='` (по умолчанию), `'!='`, `'<'`, `'>'`, `'<='`, `'>='`.
	   - Автоматически приводит `boolean` и `0 | 1`.
	3. `presetSet` (`processor_presetSet`):
	   - Проверяет сложные декларативные условия `preset.set` (плоские объекты AND, тройки `[field, op, val]`,
	     вложенные группы с `{ _isGroup: 'OR' }`).
	   - Между несколькими выбранными пресетами работает по логике OR.

	Публичные методы:
	- `isFilterMatch( filter, value, obj )` — проверяет один фильтр для объекта `obj`.
	- `isFilterListMatch( filters, data, obj )` — проверяет все включённые фильтры (`use === true`) из `filters.items` (логика AND).
	- `getStatsFilterFacets( filter, filters, data, list )` — считает количество совпадений по каждому пресету
	  с учётом остальных включённых фильтров (`otherFilters`).
*/