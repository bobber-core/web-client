// import { UiLocalStateManager, uiLocalStateManager } from '/lib/bobber/service/uiLocalStateManager.js';

import core from '/lib/bobber/utils/core.js';

"use strict";

export class UiLocalStateManager {

	prefix = 'bobber:local';

	constructor( prefix = 'bobber:local' ){

		this.prefix = prefix;

	}

	getPagePath(){

		let pathname = window.location?.pathname || '/';

		return pathname.endsWith( '/' ) ? pathname.slice( 0, -1 ) : pathname;

	}

	resolveControlPath( control ){

		if( core.isString( control ) ) return control;

		let chain = [];
		let current = control;

		while( current ){

			let segment = current.prop?.id ?? current.prop?.name;

			if( !core.isNil( segment ) && segment !== '' ){

				chain.unshift( String( segment ) );

			}

			current = current.parentControl;

		}

		return chain.join( '/' ) || 'default';

	}

	buildStorageKey( target, stateKey ){

		let pagePath = this.getPagePath();
		let controlPath = this.resolveControlPath( target );

		return `${this.prefix}:${pagePath}/${controlPath}/${stateKey}`;

	}

	get( target, stateKey, defaultValue = null ){

		let storageKey = this.buildStorageKey( target, stateKey );

		try {

			let raw = localStorage.getItem( storageKey );
			if( core.isNil( raw ) ) return defaultValue;

			return JSON.parse( raw );

		} catch {

			return defaultValue;

		}

	}

	getIf( target, stateKey, condition, defaultValue = null ){

		return condition ? this.get( target, stateKey, defaultValue ) : defaultValue;

	}

	set( target, stateKey, value ){

		let storageKey = this.buildStorageKey( target, stateKey );
		let isEmpty = !core.isNumber( value ) && !core.isBoolean( value ) && core.isEmpty( value );

		try {

			if( isEmpty ){

				localStorage.removeItem( storageKey );

			} else {

				localStorage.setItem( storageKey, JSON.stringify( value ) );

			}

		} catch {}

	}

	setFilled( target, stateKey, value ){

		core.isFilled( value ) ? this.set( target, stateKey, value ) : this.remove( target, stateKey );

	}

	remove( target, stateKey ){

		let storageKey = this.buildStorageKey( target, stateKey );

		try {

			localStorage.removeItem( storageKey );

		} catch {}

	}

}

export const uiLocalStateManager = new UiLocalStateManager();

/* Описание, API

	UiLocalStateManager — синхронный менеджер локальных интерфейсных настроек контролов в localStorage,
	изолированный по чистому URL страницы (location.pathname, без query-параметров и hash).

	Автоматически строит путь настройки по цепочке родителей контрола (prop.id ?? prop.name):
	например: bobber:local:/tools/91/dialogTable8888Debug/schedules/columnLayout

	ОСНОВНЫЕ МЕТОДЫ:
	- uiLocalStateManager.get( control, stateKey, defaultValue = null )               -> Чтение настройки контрола
	- uiLocalStateManager.getIf( control, stateKey, condition, defaultValue = null )  -> Условное чтение настройки (при false сразу возвращает defaultValue)
	- uiLocalStateManager.set( control, stateKey, value )                             -> Сохранение настройки (при пустом значении удаляет ключ)
	- uiLocalStateManager.setFilled( control, stateKey, value )                       -> Сохранение только заполненного значения, иначе удаление ключа
	- uiLocalStateManager.remove( control, stateKey )                                 -> Удаление настройки
	- uiLocalStateManager.resolveControlPath( control )                               -> Возвращает путь иерархии ('dialogId/tableName')

*/