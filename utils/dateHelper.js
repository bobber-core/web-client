
// import dateHelper from '/lib/bobber/utils/dateHelper.js';

"use strict";

const MONTH_NAMES = [ "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь" ];

let dateHelper = {

    format(date, str){

		if( !( date instanceof Date ) || isNaN( date.getTime() ) ) return '';

        return str.replace(/YYYY|MMMM|MM|DD|чч|мм|сс/g, matched => {
            switch (matched) {
                case 'YYYY': return date.getFullYear();
                case 'MMMM': return MONTH_NAMES[date.getMonth()];
                case 'MM':   return ('0' + (date.getMonth() + 1)).slice(-2);
                case 'DD':   return ('0' + date.getDate()).slice(-2);
                case 'чч':   return ('0' + date.getHours()).slice(-2);
                case 'мм':   return ('0' + date.getMinutes()).slice(-2);
                case 'сс':   return ('0' + date.getSeconds()).slice(-2);
                default:     return matched;
            }
        });
    
	},

    toStr(date){

        return this.format(date, 'YYYY.MM.DD');

    },

    // === КАЛЕНДАРНАЯ МАТЕМАТИКА ===

    getBegOfYear(date){

        return new Date(date.getFullYear(), 0, 1);

    },

    getEndOfYear(date){

        return new Date(date.getFullYear(), 12, 0);

    },

    getBegOfMonth(date){

        return new Date(date.getFullYear(), date.getMonth(), 1);

    },

    getEndOfMonth(date){

        return new Date(date.getFullYear(), date.getMonth() + 1, 0);

    },

    getBegOfWeek(date){

        let dayWeek = date.getDay();

        let day = dayWeek === 0 ? 6 : dayWeek - 1;

        return new Date(date.getFullYear(), date.getMonth(), date.getDate() - day);

    },

    getEndOfWeek(date){

        let dayWeek = date.getDay();

        let day = dayWeek === 0 ? 0 : 7 - dayWeek;

        return new Date(date.getFullYear(), date.getMonth(), date.getDate() + day);

    },

    getBegOfDay(date){

        return new Date(date.getFullYear(), date.getMonth(), date.getDate());

    },

    setTime(date, timeDate){

        return new Date(

            date.getFullYear(), date.getMonth(), date.getDate(), 

            timeDate.getHours(), timeDate.getMinutes(), timeDate.getSeconds()

        );

    },

    // === МОДИФИКАТОРЫ ВРЕМЕНИ ===

    addSecond(date, v = 1){

        let d = new Date(date.getTime());

        d.setSeconds(d.getSeconds() + v);

        return d;

    },

    addDay(date, v = 1){

        let d = new Date(date.getTime());

        d.setDate(d.getDate() + v);

        return d;

    },

    addMonth(date, v = 1){

        let d = new Date(date.getTime());

        d.setMonth(d.getMonth() + v);

        return d;

    },

    addYear(date, v = 1){

        let d = new Date(date.getTime());

        d.setFullYear(d.getFullYear() + v);

        return d;

    },

    // === ФОРМАТИРОВАНИЕ ДЛЯ ФРОНТЕНДА ===

    getValueFormat(date, format){

		let value = { title: '', value: '' };

        if( !( date instanceof Date ) || isNaN( date.getTime() ) ){

            value.value = '';
            value.title = '';

            return value;

        }

        switch( format ) {

            case 'year':

                value.value = this.toStr(this.getBegOfYear(date));
                value.title = this.format(this.getBegOfYear(date), 'YYYYг.');

                break;

            case 'month':

                value.value = this.toStr(this.getBegOfMonth(date));
                value.title = this.format(this.getBegOfMonth(date), 'MMMM YYYYг.');

                break;

            case 'day':

                value.value = this.toStr(this.getBegOfDay(date));
                value.title = this.toStr(this.getBegOfDay(date));

                break;

            case 'daytime':

                value.value = date; 
                value.title = this.format(date, 'YYYY.MM.DD чч:мм:сс');

                break;

            case 'time':

                value.value = date;
                value.title = this.format(date, 'чч:мм:сс');

                break;

            default:

                value.value = date;
                value.title = date;

        }

        return value;

    }

};

export default dateHelper;