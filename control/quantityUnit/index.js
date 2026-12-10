// import { QuantityUnit } from '/lib/bobber/control/quantityUnit/index.js';

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import { CompositeControl } from '/lib/bobber/control/atoms/compositeControl/index.js';

"use strict";


let scopeNameClass = 'QuantityUnit';

class QuantityUnit extends CompositeControl {

	constructor( prop, opts, parent ){

		prop.placeholder ??= 'Не указано';

		prop.buttons ??= { clear: true };

		super( prop, opts, parent );

	}

	getChildrenConfig(){

		let { prop } = this;

		let basePath = prop.pathData !== undefined ? prop.pathData : prop.name;
		let pathAmount = prop.pathAmount ?? ( basePath ? `${basePath}.amount` : 'amount' );
		let pathUnit   = prop.pathUnit   ?? ( basePath ? `${basePath}.unit`   : 'unit' );

		let items = {

			amount: {
				name: 'amount',
				type: 'bobber.input',
				controlType: 'number',
				showLegend: false,
				placeholder: prop.placeholderAmount ?? 'Кол-во',
				buttons: prop.buttonsAmount ?? {},
				pathData: pathAmount
			},

			unit: {
				name: 'unit',
				type: 'bobber.refInput',
				showLegend: false,
				placeholder: prop.placeholderUnit ?? 'Ед. изм.',
				buttons: prop.buttonsUnit ?? { clear: true },
				pathData: pathUnit,
				...( prop.entityList     && { entityList: prop.entityList } ),
				...( prop.pathEntityList && { pathEntityList: prop.pathEntityList } ),
				...( prop.sourceProvider && { sourceProvider: prop.sourceProvider } )
			}

		};

		let imap = [ 'amount', 'unit' ];

		return { items, imap };

	}

	async validateComposite(){

		let amountVal = this.getChild( 'amount' )?.value;
		let unitVal   = this.getChild( 'unit' )?.value;

		let hasAmount = core.isFilled( amountVal );
		let hasUnit   = core.isFilled( unitVal );

		if( hasAmount !== hasUnit ){

			return hasAmount
				? 'Укажите единицу измерения'
				: 'Укажите количество';

		}

		return true;

	}

}

bobber.controls.register( 'bobber.quantityUnit', QuantityUnit );


//console.log( '[ QuantityUnit:: Инициализация модуля ]' );

export { QuantityUnit };



/* Описание, Примеры, Examples

	=============================================================================
	ОБЩАЯ СПЕЦИФИКАЦИЯ КОНТРОЛА ( bobber.quantityUnit )
	=============================================================================
	Составной транзакционный контрол ввода величины и единицы измерения
	( на базе bobber.compositeControl ).
	Внутри содержит пару дочерних контролов: числовой `bobber.input` ('amount')
	и справочный `bobber.refInput` ('unit').

	ОСОБЕННОСТИ:
	- Работает по принципу «всё или ничего» (если не задано `allowEmptyUnit: true`):
	  нельзя сохранить число без единицы измерения и наоборот.
	- По умолчанию пишет в `${pathData}.amount` и `${pathData}.unit` (или в явные
	  плоские пути `pathAmount` / `pathUnit`).
	- В режиме покоя склеивает значение и единицу измерения в единую строку: «100 кг».


	=============================================================================
	ВАРИАНТ 1: Вложенный объект в стейте ( pathData: 'data.weight' )
	=============================================================================
	weight: {
		name: 'weight',
		type: 'bobber.quantityUnit',
		title: 'Вес товара',
		layout: 'stacked',						-> Раскладка legend/body: inline, stacked, adaptive. default - 'stacked'
		pathData: 'data.weight',				-> Запишет объект { amount: 100, unit: 'kg', unitRef: {...} }
		pathEntityList: 'enums.units',			-> Справочник единиц измерения
		placeholder: 'Не указано',
		placeholderAmount: 'Вес',
		placeholderUnit: 'Ед.',
		buttons: { clear: true }
	},


	=============================================================================
	ВАРИАНТ 2: Плоские пути в корне стейта ( pathAmount / pathUnit )
	=============================================================================
	volume: {
		name: 'volume',
		type: 'bobber.quantityUnit',
		title: 'Объём / Количество',
		layout: 'stacked',
		pathAmount: 'data.volumeAmount',		-> Пишет число напрямую в data.volumeAmount
		pathUnit: 'data.volumeUnit',			-> Пишет ID единицы напрямую в data.volumeUnit
		entityList: [
			{ id: 'l',   title: 'л' },
			{ id: 'ml',  title: 'мл' },
			{ id: 'pcs', title: 'шт.' }
		],
		placeholderAmount: 'Кол-во',
		placeholderUnit: 'Ед.'
	}

*/
