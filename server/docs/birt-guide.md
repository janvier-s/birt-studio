source: birt
title: Eclipse BIRT user guide
licence: EPL-2.0, Copyright (c) Actuate Corporation 2005-2013 and the Eclipse BIRT contributors
from: https://github.com/eclipse-birt/birt
version: 2026-12-24, commit 28532738ba
changes: converted to Markdown, without pictures and navigation, some pages left out

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingReference.24.1.html

## Scripting Reference

This chapter provide reference information for the BIRT JavaScript classes. BIRT provides several JavaScript classes in addition to the native JavaScript classes that are a part of Rhino JavaScript. A report developer can access any of the BIRT classes and their properties and functions when writing an expression. The BIRT classes appear in the expression builder's Category list as BIRT Functions.

BIRT event handlers written in Java code cannot directly access the BIRT JavaScript classes. It is possible to partially circumvent this restriction, however, by defining a new user property on an element and assigning the value of that property using a JavaScript expression. The JavaScript expression can use any of the BIRT JavaScript objects. Since Java code has access to the value of a user property, Java code can, in this way, access the result of evaluating a JavaScript expression. The primary restriction of this technique is that the expression is evaluated at the time the element is created and is therefore static.

For more information on writing Java scripts, see Using Scripting in a Report Design.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingReference.24.2.html

## BIRT JavaScript classes quick reference

Table 24-1 lists the BIRT JavaScript classes.

Table 24-1 Actuate JavaScript API classes

JavaScript class

Description

BirtComp

Compares values

BirtDateTime

Calculates dates and times

BirtDuration

Calculates durations

BirtMath

Performs mathematic calculations.

BirtStr

Performs string operations

Finance

Performs financial calculations

Formatter

Generated formatted strings

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingReference.24.3.html

## Class BirtComp

The BirtComp class provides functions to compare values, for example, to test if a value is equal to, greater than, or less than another value. All the functions return boolean values. This class is static. The application cannot create instances of the class.

### BirtComp.anyOf

This function compares one or more values to the contents of a field,.

**Syntax**
```
boolean BirtComp.anyOf( source, target1, ..., targetN )
```

**Parameters**

**source**

A field with contents to use for comparison.

**target**

The value or values to find in source.

**Returns**

Boolean. True if a target value matches a value in source; returns false otherwise.

**Examples**

The following example tests if Canada, Mexico, or USA are values in the Country field. If any one of the countries is in the field, the function returns true.
```
BirtComp.anyOf(dataSetRow["Country"], "Canada", "Mexico", "USA")
```

The following example tests if Jan 15, 2009 or Jan 31, 2009 are values in the payDate field:
```
BirtComp.anyOf(dataSetRow["payDate"], "2009-01-15", "2009-01-31")
```

The following example tests if two specific product codes are values in the productCode field. If either value appears in the field, the string Obsolete is displayed; otherwise the productCode value is displayed as it appears in the field.
```
if (BirtComp.anyOf(dataSetRow["PRODUCTCODE"], "S18_1749", "S18_2248" )){
displayString = "Obsolete"
}else{
dataSetRow["PRODUCTCODE"]
}
```

### BirtComp.between

This function tests if a value is between two specified values.

**Syntax**
```
boolean BirtComp.between( source, target1, target2 )
```

**Parameters**

**source**

The value to test.

**target1**

The first value in the range of values to compare to.

**target2**

The second value in the range of values to compare to.

**Returns**

True if the source value is between the target1 and target values; returns false otherwise.

**Examples**

The following expressions test field values to see if they are within a specified range of values:
```
BirtComp.between( row["SalesTotal"], 10000, 20000 )
BirtComp.between( row["CustomerName"], "A", "M" )
BirtComp.between( row["OrderDate"], "2009-01-01", "2009-01-31" )
```

The following example calculates shipment dates. If an OrderDate value is in December 2008 (between 12/01/08 and 12/31/08), add 5 days to the OrderDate value. If an OrderDate value is in a month other than December, add 3 days to the OrderDate value.
```
if (BirtComp.between(row["OrderDate"], "2008-12-01", "2008-12-31" )){
shipDate = BirtDateTime.addDay( row["OrderDate"], 5 )
}
else{
ShipDate = BirtDateTime.addDay( row["OrderDate"], 3 )
}
```

### BirtComp.compareString

This function tests if a string value matches another string value, given specified conditions.

**Syntax**
```
boolean BirtComp.compareString( source1, source2, ignoreCase, trim )
```

**Parameters**

**source1**

The first string value to use in the comparison.

**source2**

The second string value to use in the comparison.

**ignoreCase**

Specify true to perform a case-insensitive comparison. Specify false to perform a case-sensitive comparison.

**trim**

Specify true to remove any leading or trailing blanks before comparing the two values. Blanks in the middle of a string are not removed. Specify false if you want the comparison to include leading or trailing blanks.

**Returns**

True if the source1 value matches the source2 value; returns false otherwise.

**Examples**

The following expressions compare strings with different conditions specified:
```
BirtComp.compareString( "Jackson", "Jackson", false, false ) // returns true
BirtComp.compareString( "Jackson", "jackson", false, true ) // returns false
BirtComp.compareString( "Jackson", "jackson", true, false ) // returns true
BirtComp.compareString( "Jackson ", "jackson", true, false ) // returns false
BirtComp.compareString( "Jackson ", "jackson", true, true ) // returns true
```

### BirtComp.equalTo

This function tests if a value is equal to another value.

**Syntax**
```
boolean BirtComp.equalTo( source, target )
```

**Parameters**

**source**

The first value to use in the comparison.

**target**

The second value to use in the comparison.

**Returns**

True if the source value is equal to the target value; returns false otherwise.

**Examples**

The following expressions test field values to see if they are equal to specified values:
```
BirtComp.equalTo( row["SalesTotal"], 10000 )
BirtComp.equalTo( row["Country"], "France" )
BirtComp.equalTo( row["OrderDate"], "2009-02-15" )
```

### BirtComp.greaterOrEqual

This function tests if a value is greater than or equal to another value.

**Syntax**
```
boolean BirtComp.greaterOrEqual( source, target )
```

**Parameters**

**source**

The first value to use in the comparison.

**target**

The second value to use in the comparison.

**Returns**

True if the source value is greater than or equal to the target value; returns false otherwise.

**Examples**

The following expressions test field values to see if they are greater than or equal to specified values:
```
BirtComp.greaterOrEqual( row["SalesTotal"], 10000 )
BirtComp.greaterOrEqual( row["ProductCode"], "S50_4000" )
BirtComp.greaterOrEqual( row["OrderDate"], "2009-02-15" )
```

### BirtComp.greaterThan

This function tests if a value is greater than another value.

**Syntax**
```
boolean BirtComp.greaterThan( source, target )
```

**Parameters**

**source**

The first value to use in the comparison.

**target**

The second value to use in the comparison.

**Returns**

True if the source value is greater than the target value; returns false otherwise.

**Examples**

The following expressions test field values to see if they are greater than specified values:
```
BirtComp.greaterThan( row["SalesTotal"], 10000 )
BirtComp.greaterThan( row["CustomerName"], "M" )
BirtComp.greaterThan( row["OrderDate"], "2009-02-15" )
```

### BirtComp.lessOrEqual

This function tests if a value is less than or equal to another value.

**Syntax**
```
boolean BirtComp.lessOrEqual( source, target )
```

**Parameters**

**source**

The first value to use in the comparison.

**target**

The second value to use in the comparison.

**Returns**

True if the source value is less than or equal to the target value; returns false otherwise.

**Examples**

The following expressions test field values to see if they are less than or equal to specified values:
```
BirtComp.lessOrEqual( row["SalesTotal"], 10000 )
BirtComp.lessOrEqual( row["ProductCode"], "S18_4000" )
BirtComp.lessOrEqual( row["OrderDate"], "2009-02-15" )
```

### BirtComp.lessThan

This function tests if a value is less than another value.

**Syntax**
```
boolean BirtComp.lessThan( source, target )
```

**Parameters**

**source**

The first value to use in the comparison.

**target**

The second value to use in the comparison.

**Returns**

True if the source value is less than the target value; returns false otherwise.

**Examples**

The following expressions test field values to see if they are less than specified values:
```
BirtComp.lessThan( row["SalesTotal"], 10000 )
BirtComp.lessThan( row["CustomerName"], "M" )
BirtComp.lessThan( row["OrderDate"], "2009-02-15" )
```

### BirtComp.like

This function tests if a string value matches a pattern. The pattern must use SQL pattern-matching syntax.

**Syntax**
```
boolean BirtComp.like( source, target )
```

**Parameters**

**source**

The string value to evaluate.

**target**

The string pattern to match. You must enclose the pattern in double quotation marks (" "). Use the correct case when typing the characters that you want to match. You can use the following special character in a pattern:
- A percent character (%) matches zero or more characters. For example, %ace% matches any string value that contains the substring ace, such as Facebook and MySpace. It does not match Ace Corporation because this string contains a capital A, and not the lowercase a.
- An underscore character (_) that matches exactly one character. For example, t_n matches tan, ten, tin, and ton. It does not match teen or tn.

To match a literal percent (%) or underscore (_) character, precede those characters with two backslash (\\) characters. For example, to match S_10, use the following pattern:
```
S\\_10
```

To match 50%, use the following pattern:
```
50\\%
```

**Returns**

True if the source value matches the target value; returns false otherwise.

**Examples**

The following example returns true for values in the productCode field that start with S18:
```
BirtComp.like( row["productCode"], "S18%" )
```

The following example returns true for productName values that contain the substring Ford preceded by a single character:
```
BirtComp.like( row["productName"], "_Ford%" )
```

### BirtComp.match

This function tests if a string value matches a pattern. The pattern must use JavaScript regular expression syntax.

**Syntax**
```
boolean BirtComp.match( source, target )
```

**Parameters**

**source**

The string value to evaluate.

**target**

The string pattern to match. In JavaScript regular expression syntax, you specify a pattern within a pair of forward slash (/) characters. You can use any special character supported by JavaScript regular expressions, such as the following:
- A question mark (?) matches zero or one occurrence of the character previous to it. For example, /te?n/ matches tn, ten, and often. It does not match teen or intern.
- An asterisk (*) matches zero or any number of occurrences of the character previous to it. For example, /te*n/ matches tn, ten, often, and teen. It does not match intern.
- A period (.) matches any character. For example, /te.*/ matches ten, often, teen, intern.
- A caret (^) specifies that the substring to look for is at the beginning of a string. For example, /^ten/ matches ten, tennis, and tense. It does not match often or pretend.
- An i character specifies a case-insensitive search. For example, /smith/i matches Smith, blacksmith, and Smithsonian.

To match a special character literally, precede the special character with a backslash (\) character. For example, to match S*10, use the following pattern:
```
/S\*10/
```

**Returns**

True if the source value matches the target value; returns false otherwise.

**Examples**

The following example returns true for values in the productCode field that start with S18:
```
BirtComp.match( row["productCode"], /^S18/ )
```

The following example returns true for productName values that contain the substring Ford:
```
BirtComp.match( row["productName"], /Ford/ )
```

### BirtComp.notBetween

This function tests if a value is not between two specified values.

**Syntax**
```
boolean BirtComp.notBetween( source, target1, target2 )
```

**Parameters**

**source**

The value to test.

**target1**

The first value in the range of values to compare to.

**target2**

The second value in the range of values to compare to.

**Returns**

True if the source value is not between the target1 and target values; returns false otherwise.

**Examples**

The following expressions test field values to see if they are outside a specified range of values:
```
BirtComp.notBetween( row["SalesTotal"], 10000, 20000 )
BirtComp.notBetween( row["CustomerName"], "A", "M" )
BirtComp.notBetween( row["OrderDate"], "2009-01-01", "2009-01-31" )
```

The following example calculates shipment dates. If an OrderDate value is not in December 2008 (not between 12/01/08 and 12/31/08), add 3 days to the OrderDate value. If an OrderDate value is in December, add 5days to the OrderDate value.
```
if (BirtComp.notBetween(row["OrderDate"], "2008-12-01", "2008-12-31" )){
shipDate = BirtDateTime.addDay( row["OrderDate"], 3 )
}
else{
ShipDate = BirtDateTime.addDay( row["OrderDate"], 5 )
}
```

### BirtComp.notEqual

This function tests if a value is not equal to another value.

**Syntax**
```
boolean BirtComp.notEqual( source, target )
```

**Parameters**

**source**

The first value to use in the comparison.

**target**

The second value to use in the comparison.

**Returns**

True if the source value is not equal to the target value; returns false otherwise.

**Examples**

The following expressions test field values to see if they are not equal to specified values:
```
BirtComp.notEqual( row["SalesTotal"], 10000 )
BirtComp.notEqual( row["Country"], "France" )
BirtComp.notEqual( row["OrderDate"], "2009-02-15" )
```

### BirtComp.notLike

This function tests if a string value does not match a pattern. The pattern must use SQL pattern-matching syntax.

**Syntax**
```
boolean BirtComp.notLike( source, target )
```

**Parameters**

**source**

The string value to evaluate.

**target**

The string pattern to compare to. You must enclose the pattern in double quotation marks (" "). Use the correct case when typing the characters that you want to match. You can use the following special character in a pattern:
- A percent character (%) matches zero or more characters. For example, %ace% matches any string value that contains the substring ace, such as Facebook and MySpace. It does not match Ace Corporation because this string contains a capital A, and not the lowercase a.
- An underscore character (_) that matches exactly one character. For example, t_n matches tan, ten, tin, and ton. It does not match teen or tn.

To match a literal percent (%) or underscore (_) character, precede those characters with two backslash (\\) characters. For example, to match S_10, use the following pattern:
```
S\\_10
```

To match 50%, use the following pattern:
```
50\\%
```

**Returns**

True if the source value does not match the target value; returns false otherwise.

**Examples**

The following example returns false for values in the productCode field that start with S18:
```
BirtComp.notLike( row["productCode"], "S18%" )
```

The following example returns false for productName values that contain the substring Ford preceded by a single character:
```
BirtComp.notLike( row["productName"], "_Ford%" )
```

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingReference.24.4.html

## Class BirtDateTime

The BirtDateTime class provides functions to determine the amount of time between two dates or times, to add or subtract time spans, and to get parts of a date. Since date spans are just numbers, the application can use normal math on them: multiplication, division, addition, subtraction, and so on. This class is static. The application cannot create instances of the class.

### BirtDateTime.addDay

This function returns a new date that results from adding a given number of days to a date. The number of days to add can be negative. In this case, the result is as if that number is subtracted from the date.

**Syntax**
```
Date BirtDateTime.addDay( Date date, Number n )
```

**Parameters**

**date**

Date object. A date object that represents the start date.

**n**

Number object. The number of days to add to the date. Decimals are treated as integers, rounded down to the nearest integer.

**Returns**

Date object. A date that results from adding the specified number of days to the start date.

**Examples**

The following example adds days to a specific date:
```
var startDate = "2008-12-31";
var endDate;
endDate = BirtDateTime.addDay( startDate, 1 ); // returns Jan 01, 2009
endDate = BirtDateTime.addDay( startDate, -1 ); // returns Dec 30, 2008
```

The following example adds 15 days to each date value in the InvoiceDate field:
```
BirtDateTime.addDay( row["InvoiceDate"], 15 )
```

### BirtDateTime.addHour

This function returns a new date that results from adding a given number of hours to a date. The number of hours to add can be negative. In this case, the result is as if that number is subtracted from the date.

**Syntax**
```
Date BirtDateTime.addHour( Date date, Number n )
```

**Parameters**

**date**

A date object that represents the start date. If a start date does not have a time value, the function assumes the time is midnight (00:00:00).

**n**

Number object. The number of hours to add to the date.

**Returns**

Date object. A date that results from adding the specified number of hours to the start date.

**Examples**

The following example adds hours to a specific date and time:
```
var startDate = "2008-12-31 15:00:00";
var endDate;
endDate = BirtDateTime.addHour( startDate, 8 ); // returns Dec 31, 2008 11:00 PM
endDate = BirtDateTime.addHour( startDate, -8 ); // returns Dec 31, 2008 7:00 AM
```

The following example adds 36 hours to each date value in the StartTime field:
```
BirtDateTime.addHour( row["StartTime"], 36 )
```

### BirtDateTime.addMinute

This function returns a new date that results from adding a given number of minutes to a date. The number of minutes to add can be negative. In this case, the result is as if that number is subtracted from the date.

**Syntax**
```
Date BirtDateTime.addMinute( Date date, Number n )
```

**Parameters**

**date**

A date object that represents the start date. If a start date does not have a time value, the function assumes the time is midnight (00:00:00).

**n**

Number object. The number of minutes to add to the date.

**Returns**

Date object. A date that results from adding the specified number of minutes to the start date.

**Examples**

The following example adds minutes to a specific date and time:
```
var startDate = "2008-12-31 10:30:00";
var endDate;
endDate = BirtDateTime.addMinute( startDate, 45 );
// returns Dec 31, 2008 11:15 AM
endDate = BirtDateTime.addMinute( startDate, -30 );
// returns Dec 31, 2008 10:00 AM
```

The following example adds 15 minutes to each date value in the StartTime field:
```
BirtDateTime.addMinute( row["StartTime"], 15 )
```

### BirtDateTime.addMonth

This function returns a new date that results from adding a given number of months to a date. The number of months to add can be negative. In this case, the result is as if that number is subtracted from the date.

This function always returns a valid date. If necessary, the day part of the resulting date is adjusted downward to the last day of the resulting month in the resulting year. For example, if you add 1 month to Jan 31, 2008, addMonth( ) returns Feb 29, 2008 (2008 is a leap year), not Feb 31, 2008.

**Syntax**
```
Date BirtDateTime.addMonth( Date date, Number n )
```

**Parameters**

**date**

Date object. A date object that represents the start date.

**n**

Number object. The number of months to add to the date. Decimals are treated as integers, rounded down.

**Returns**

Date object. A date that results from adding the specified number of months to the start date.

**Examples**

The following example adds months to a specific date:
```
var startDate = "2008-12-31";
var endDate;
endDate = BirtDateTime.addMonth( startDate, 1 ); // returns Jan 31, 2009
endDate = BirtDateTime.addMonth( startDate, -1 ); // returns Nov 30, 2008
endDate = BirtDateTime.addMonth( startDate, 2 ); // returns Feb 28, 2009
```

The following example adds 10 months to each date value in the InvoiceDate field:
```
BirtDateTime.addMonth( row["InvoiceDate"], 10 )
```

### BirtDateTime.addQuarter

This function returns a new date that results from adding a given number of quarters to a date. A quarter is equal to three months. For example, if you add 2 quarters to Sep 10, 2008, the function returns Mar 10, 2009. The number of quarters to add can be negative. In this case, the result is as if that number is subtracted from the date.

**Syntax**
```
Date BirtDateTime.addQuarter( Date date, Number n )
```

**Parameters**

**date**

A date object that represents the start date.

**n**

Number object. The number of quarters to add to the date.

**Returns**

Date object. A date that results from adding the specified number of quarters to the start date.

**Examples**

The following example adds quarters to a specific date:
```
var startDate = "2008-12-15";
var endDate;
endDate = BirtDateTime.addQuarter( startDate, 1 ); //returns Mar 15, 2009
endDate = BirtDateTime.addQuarter( startDate, -2 ); //returns Jun 15, 2008
```

The following example adds 2 quarters to each date value in the ForecastClosing field:
```
BirtDateTime.addQuarter( row["ForecastClosing"], 2 )
```

### BirtDateTime.addSecond

This function returns a new date that results from adding a given number of seconds to a date. The number of seconds to add can be negative. In this case, the result is as if that number is subtracted from the date.

**Syntax**
```
Date BirtDateTime.addSecond( Date date, Number n )
```

**Parameters**

**date**

A date object that represents the start date. If a start date does not have a time value, the function assumes the time is midnight (00:00:00).

**n**

Number object. The number of seconds to add to the date.

**Returns**

Date object. The result from adding the specified number of seconds to the start date.

**Examples**

The following example adds seconds to a specific date and time:
```
var startDate = "2008-12-31 10:30:00";
var endDate;
endDate = BirtDateTime.addSecond( startDate, 10000 );
// returns returns Dec 31, 2008 1:16:40 PM
endDate = BirtDateTime.addSecond( startDate, -10000 );
// returns Dec 31, 2008 7:43:20 AM
```

The following example adds 6000 seconds to each date value in the StartTime field:
```
BirtDateTime.addSecond( row["StartTime"], 6000 )
```

### BirtDateTime.addWeek

This function returns a new date that results from adding a given number of weeks to a date. The number of weeks to add can be negative. In this case, the result is as if that number is subtracted from the date.

**Syntax**
```
Date BirtDateTime.addWeek( Date date, Number n )
```

**Parameters**

**date**

A date object that represents the start date.

**n**

Number Object. The number of weeks to add to the date.

**Returns**

Date object. A date that results from adding the specified number of weeks to the start date.

**Examples**

The following example adds weeks to a specific date:
```
var startDate = "2008-12-31";
var endDate;
endDate = BirtDateTime.addWeek( startDate, 1 ); // returns Jan 07, 2009
endDate = BirtDateTime.addWeek( startDate, -1 ); // returns Dec 24, 2008
```

The following example adds 2 weeks to each date value in the InvoiceDate field:
```
BirtDateTime.addWeek( row["InvoiceDate"], 2 )
```

### BirtDateTime.addYear

This function returns a new date that results from adding a given number of years to a date. The number of years to add can be negative. In this case, the result is as if that number is subtracted from the date.

**Syntax**
```
Date BirtDateTime.addYear( Date date, Number n )
```

**Parameters**

**date**

A date object that represents the start date.

**n**

Number object.The number of years to add to the date. Decimals are treated as integers, rounded down.

**Returns**

A date that results from adding the specified number of years to the start date.

**Examples**

The following example adds years to a specific date:
```
var startDate = "2008-12-31";
var endDate;
endDate = BirtDateTime.addYear( startDate, 1 ); // returns Dec 31, 2009
endDate = BirtDateTime.addYear( startDate, -1 ); // returns Dec 31, 2007
```

The following example adds 5 years to each date value in the HireDate field:
```
BirtDateTime.addYear( row["HireDate"], 5 )
```

### BirtDateTime.day

This function returns a number from 1 to 31 that represents the day of the month for a given date. For example, if the date is 2009-01-19, the function returns 19.

**Syntax**
```
integer BirtDateTime.day( Date date )
```

**Parameter**

**date**

Date object. A date object from which to get the day.

**Returns**

An integer that represents the day of the month for a given date.

**Examples**

The following example returns the day of the month for each value in the ShipDate field:
```
BirtDateTime.day( row["ShipDate"] )
```

The following example returns the day of the month for the current date:
```
BirtDateTime.day( (BirtDateTime.today())
```

### BirtDateTime.diffDay

This function returns the number of days between two dates. A day is calculated by subtracting the day value of the first date from the day value of the second date. For example, if the first date is 2008-12-30 23:59:59 and the second date is 2008-12-31 00:00:00, the function returns 1 day, even though only one second separates the two dates.

**Syntax**
```
integer BirtDateTime.diffDay( Date date1, Date date2 )
```

**Parameters**

**date1**

A date object that represents the start of the time span.

**date2**

A date object that represents the end of the time span.

**Returns**

Integer. The number of days between two dates.

**Examples**

The following example returns the number of days between specific dates:
```
BirtDateTime.diffDay( "2009-01-01", "2009-04-15" ) // returns 104
```

The following example returns the number of days from the current date to the end of 2009:
```
BirtDateTime.diffDay( BirtDateTime.today(), "2009-12-31" )
```

The following example returns the number of days between values in the InvoiceDate and PaymentDate fields:
```
BirtDateTime.diffDay( row["InvoiceDate"], row["PaymentDate"] )
```

### BirtDateTime.diffHour

This function returns the number of hours between two dates. An hour is calculated by subtracting the hour value of the first date from the hour value of the second date. For example, if the first date is 2009-01-31 1:30:00 and the second date is 2009-01-31 2:00:00, the function returns 1 hour, even though only 30 minutes separates the two dates. If a date does not have a time value, the function assumes the time is midnight (00:00:00).

**Syntax**
```
integer BirtDateTime.diffHour( Date date1, Date date2 )
```

**Parameters**

**date1**

A date object that represents the start of the time span.

**date2**

A date object that represents the end of the time span.

**Returns**

Integer. The number of hours between two dates.

**Examples**

The following example returns the number of hours between specific dates:
```
BirtDateTime.diffHour( "2009-01-31 12:00:00", "2009-02-01 12:00:00")
// returns 24
BirtDateTime.diffHour( "2009-01-31", "2009-02-01 12:00:00")
// returns 36. Because the first date does not have a time, midnight is assumed.
```

The following example returns the number of hours from the current date and time to the end of 2009:
```
BirtDateTime.diffHour( BirtDateTime.now(), "2009-12-31" );
```

The following example returns the number of hours between values in the StartTime and FinishTime fields:
```
BirtDateTime.diffHour( row["StartTime"], row["FinishTime"] )
```

### BirtDateTime.diffMinute

This function returns the number of minutes between two dates. A minute is calculated by subtracting the minute value of the first date from the minute value of the second date. For example, if the first date is 2009-01-31 1:30:59 and the second date is 2009-01-31 1:31:00, the function returns 1 minute, even though only one second separates the two dates. If a date does not have a time value, the function assumes the time is midnight (00:00:00).

**Syntax**
```
integer BirtDateTime.diffMinute( Date date1, Date date2 )
```

**Parameters**

**date1**

A date object that represents the start of the time span.

**date2**

A date object that represents the end of the time span.

**Returns**

Integer. The number of minutes between two dates.

**Examples**

The following example returns the number of minutes between specific dates:
```
BirtDateTime.diffMinute( "2009-01-31 1:30:30", "2009-01-31 10:45:00")
// returns 555
BirtDateTime.diffMinute( "2009-01-31", "2009-01-31 12:00:00")
// returns 720. Because the first date does not have a time, midnight is assumed.
```

The following example returns the number of minutes from the current date and time to the beginning of 2010:
```
BirtDateTime.diffMinute( BirtDateTime.now(), "2010-01-01" )
```

The following example returns the number of minutes between values in the StartTime and FinishTime fields:
```
BirtDateTime.diffMinute( row["StartTime"], row["FinishTime"] )
```

### BirtDateTime.diffMonth

This function returns the number of months between two dates. A month is calculated by subtracting the month value of the first date from the month value of the second date. For example, if the first date is 2009-01-31 and the second date is 2009-02-01, the function returns 1 month, even though only one day separates the two dates.

**Syntax**
```
integer BirtDateTime.diffMonth( Date date1, Date date2 )
```

**Parameters**

**date1**

A date object that represents the start of the time span.

**date2**

A date object that represents the end of the time span.

**Returns**

Integer. The number of months between two dates.

**Examples**

The following example returns the number of months between specific dates:
```
BirtDateTime.diffMonth( "2009-01-31", "2009-04-15") // returns 3
```

The following example returns the number of months from the current date to the beginning of 2010:
```
BirtDateTime.diffMonth( BirtDateTime.today(), "2010-01-01" );
```

The following example returns the number of months between values in the ProjectStart and ProjectComplete fields:
```
BirtDateTime.diffMonth( row["ProjectStart"], row["ProjectComplete"] )
```

### BirtDateTime.diffQuarter

This function returns the number of quarters between two dates. A quarter is calculated by subtracting the month value of the first date from the month value of the second date. A difference of 3 months is equal to 1 quarter. For example, if the first date is 2009-01-31 and the second date is 2009-07-01, the function returns 2. If the first date is 2009-01-01 and the second date is 2009-09-30, the function also returns 2.

**Syntax**
```
integer BirtDateTime.diffQuarter( Date date1, Date date2 )
```

**Parameters**

**date1**

A date object that represents the start of the time span.

**date2**

A date object that represents the end of the time span.

**Returns**

Integer. The number of quarters between two dates.

**Examples**

The following example returns the number of quarters between specific dates:
```
BirtDateTime.diffQuarter( "2009-01-31", "2009-04-15") // returns 1
```

The following example returns the number of quarters from the current date to the beginning of 2010:
```
BirtDateTime.diffQuarter( BirtDateTime.today(), "2010-01-01" );
```

The following example returns the number of quarters between values in the ProjectStart and ProjectComplete fields:
```
BirtDateTime.diffQuarter( row["ProjectStart"], row["ProjectComplete"] )
```

### BirtDateTime.diffSecond

This function returns the number of seconds between two dates. If a date does not have a time value, the function assumes the time is midnight (00:00:00).

**Syntax**
```
integer BirtDateTime.diffSecond( date1, date2 )
```

**Parameters**

**date1**

A date object that represents the start of the time span.

**date2**

A date object that represents the end of the time span.

**Returns**

Integer. The number of seconds between two dates.

**Examples**

The following example returns the number of seconds between specific dates:
```
BirtDateTime.diffSecond( "2009-01-31 11:30:30", "2009-01-31 12:00:00")
// returns 1770
BirtDateTime.diffSecond( "2009-01-31", "2009-01-31 1:00:00")
// returns 3600. Because the first date does not have a time, midnight is assumed.
```

The following example returns the number of seconds from the current date and time to the beginning of 2010:
```
BirtDateTime.diffSecond( BirtDateTime.now(), "2010-01-01" )
```

The following example returns the number of seconds between values in the StartTime and FinishTime fields:
```
BirtDateTime.diffSecond( row["StartTime"], row["FinishTime"] )
```

### BirtDateTime.diffWeek

This function returns the number of weeks between two dates. A week is calculated by subtracting the week number of the first date from the week number of the second date. For example, if the first date is 2009-01-02 (week 1 of the year) and the second date is 2009-01-05 (week 2 of the year), the function returns 1 week, even though only three days separates the two dates.

**Syntax**
```
integer BirtDateTime.diffWeek( Date date1, Date date2 )
```

**Parameters**

**date1**

A date object that represents the start of the time span.

**date2**

A date object that represents the end of the time span.

**Returns**

Integer. The number of weeks between two dates.

**Examples**

The following example returns the number of weeks between specific dates:
```
BirtDateTime.diffWeek( "2009-01-01", "2009-02-01") // returns 5
```

The following example returns the number of weeks from the current date to the beginning of 2010:
```
BirtDateTime.diffWeek( BirtDateTime.today(), "2010-01-01" );
```

The following example returns the number of weeks between values in the ProjectStart and ProjectComplete fields:
```
BirtDateTime.diffWeek( row["ProjectStart"], row["ProjectComplete"] )
```

### BirtDateTime.diffYear

This function returns the number of years between two dates. A year is calculated by subtracting the year value of the first date from the year value of the second date. For example, if the first date is 2009-01-01 and the second date is 2009-12-31, the function returns 0. If the first date is 2008-11-15 and the second date is 2009-01-15, the function returns 1.

**Syntax**
```
integer BirtDateTime.diffYear( Date date1, Date date2 )
```

**Parameters**

**date1**

A date object that represents the start of the time span.

**date2**

A date object that represents the end of the time span.

**Returns**

Integer. The number of years between two dates.

**Examples**

The following example returns the number of years between specific dates:
```
BirtDateTime.diffYear( "2005-01-01", "2009-06-01") // returns 4
```

The following example returns the number of years between each value in the HireDate field and the current date:
```
BirtDateTime.diffYear( row["HireDate"], BirtDateTime.today() )
```

### BirtDateTime.diffYear

This function returns the number of years between two dates. A year is calculated by subtracting the year value of the first date from the year value of the second date. For example, if the first date is 2009-01-01 and the second date is 2009-12-31, the function returns 0. If the first date is 2008-11-15 and the second date is 2009-01-15, the function returns 1.

**Syntax**
```
integer BirtDateTime.diffYear( Date date1, Date date2 )
```

**Parameters**

**date1**

A date object that represents the start of the time span.

**date2**

A date object that represents the end of the time span.

**Returns**

Integer. The number of years between two dates.

**Examples**

The following example returns the number of years between specific dates:
```
BirtDateTime.diffYear( "2005-01-01", "2009-06-01") // returns 4
```

The following example returns the number of years between each value in the HireDate field and the current date:
```
BirtDateTime.diffYear( row["HireDate"], BirtDateTime.today() )
```

### BirtDateTime.firstDayOfMonth

This function returns the date for the first day of the month in which the input date falls.

**Syntax**
```
Date BirtDateTime.firstDayOfMonth( Date date)
```

**Parameters**

**date**

A date object from which to get the month.

**Returns**

Date object. The first day of the month for a given date.

**Examples**

The following example shows the month values returned for a specific date:
```
BirtDateTime.firstDayOfMonth( "2009-02-15" ) // returns 2009-02-01
```

### BirtDateTime.firstDayOfQuarter

This function returns the date for the first day of the quarter in which the input date falls.

**Syntax**
```
Date BirtDateTime.firstDayOfQuarter( Date date)
```

**Parameters**

**date**

A date object from which to get the quarter.

**Returns**

Date object. The first day of the quarter for a given date.

**Examples**

The following example shows the quarter values returned for a specific date:
```
BirtDateTime.firstDayOfQuarter( "2009-02-15" ) // returns 2009-01-01
```

### BirtDateTime.firstDayOfWeek

This function returns the date for the first day of the Week in which the input date falls, which is always a Sunday.

**Syntax**
```
Date BirtDateTime.firstDayOfWeek( Date date)
```

**Parameters**

**date**

A date object from which to get the Week.

**Returns**

Date object. The first day of the Week for a given date.

**Examples**

The following example shows the Week values returned for a specific date:
```
BirtDateTime.firstDayOfWeek( "2009-02-15" ) // returns 2009-02-15
```

### BirtDateTime.firstDayOfYear

This function returns the date for the first day of the Year in which the input date falls.

**Syntax**
```
Date BirtDateTime.firstDayOfYear( Date date)
```

**Parameters**

**date**

A date object from which to get the Year.

**Returns**

Date object. The first day of the Year for a given date.

**Examples**

The following example shows the Year values returned for a specific date:
```
BirtDateTime.firstDayOfYear( "2009-02-15" ) // returns 2009-01-01
```

### BirtDateTime.month

This function returns the month for a given date. Depending on the option you specify, the function returns the month as a number, the full month name, or the abbreviated month name. The month name is locale-specific.

**Syntax**
```
string BirtDateTime.month( Date date, integer option )
```

**Parameters**

**date**

A date object from which to get the month.

**option**

Integer. Optional. A number that represents the month format to return. Use one of the following values:
- 1 to get the month as a number from 1 to 12
- 2 to get the full month name, for example, January
- 3 to get the abbreviated month name, for example, Jan

If you omit this argument, the function returns the month as a number.

**Returns**

String. The month for a given date.

**Examples**

The following example shows the month values returned for a specific date:
```
BirtDateTime.month( "2009-02-15" ) // returns 2
BirtDateTime.month( "2009-02-15", 2 ) // returns February
BirtDateTime.month( "2009-02-15", 3) // returns Feb
```

The following example returns the month for the current date:
```
BirtDateTime.month( (BirtDateTime.today() )
```

### BirtDateTime.now

This function returns the current date and time, for example, Feb 2, 2009 2:05 PM.

**Syntax**
```
Date BirtDateTime.now( )
```

**Returns**

Date object. The current date and time.

**Example**

The following example returns the number of hours from the current date and time to Christmas:
```
BirtDateTime.diffHour( BirtDateTime.now(), "2009-12-25" )
```

### BirtDateTime.quarter

This function returns a number from 1 to 4 that represents the quarter in which a given date falls. The first quarter begins on January 1.

**Syntax**
```
integer BirtDateTime.quarter( Date date )
```

**Parameter**

**date**

A date object from which to get the quarter number.

**Returns**

Integer. The quarter number for a given date.

**Examples**

The following example shows the quarter numbers returned for specific dates:
```
BirtDateTime.quarter( "2009-02-15" ) // returns 1
BirtDateTime.quarter( "2009-07-10" ) // returns 3
```

The following example returns the quarter number for each value in the CloseDate field:
```
BirtDateTime.quarter( row["CloseDate"] )
```

The following example returns the quarter number for the current date:
```
BirtDateTime.quarter( (BirtDateTime.today() )
```

### BirtDateTime.today

This function returns the current date that includes a time value of midnight, for example, Feb 2, 2009 12:00 AM.

**Syntax**
```
Date BirtDateTime.today( )
```

**Returns**

Date object. The current date with a time value of midnight.

**Examples**

The following example returns the number of days from the current date to Christmas:
```
BirtDateTime.diffDay( BirtDateTime.today(), "2009-12-25" )
```

The following example calculates the number of years from each value in the HireDate data field to the current date.
```
BirtDateTime.diffYear( [HireDate], BirtDateTime.today() )
```

### BirtDateTime.week

This function returns a number from 1 to 52 that represents the week number for a given date.

**Syntax**
```
integer BirtDateTime.week( date )
```

**Parameter**

**date**

A date object from which to get the week number.

**Returns**

Integer. The week number for a given date.

**Examples**

The following example shows the week numbers returned for specific dates:
```
BirtDateTime.week( "2009-02-15" ) // returns 8
BirtDateTime.week( "2009-10-12" ) // returns 42
```

The following example returns the week number for each value in the CloseDate field:
```
BirtDateTime.week( row["CloseDate"] )
```

The following example returns the week number for the current date:
```
BirtDateTime.week( (BirtDateTime.today() )
```

### BirtDateTime.weekDay

This function returns the day of the week for a given date. Depending on the option you specify, the function returns the day of the week as a number, the full weekday name, or the abbreviated weekday name. The weekday name is locale-specific.

**Syntax**
```
string BirtDateTime.weekDay( Date date, integer option )
```

**Parameters**

**date**

A date object from which to get the day of the week.

**option**

Integer. Optional. A number that represents the format to return. Use one of the following values:
- 1 to get the day as a number from 1 (Sunday) to 7 (Saturday)
- 2 to get the day as a number from 1 (Monday) to 7 (Sunday)
- 3 to get the day as a number from 0 (Monday) to 6 (Sunday)
- 4 to get the full weekday name, for example, Wednesday
- 5 to get the abbreviated weekday name, for example Wed

If you omit this argument, the function assumes option 1.

**Returns**

String. The day of the week for a given date.

**Examples**

The following example shows the week day values returned for a specific date:
```
BirtDateTime.weekDay( "2009-02-02" ) // returns 2
BirtDateTime.weekDay( "2009-02-02", 2 ) // returns 1
BirtDateTime.weekDay( "2009-02-02", 4 ) // returns Monday
```

The following example returns the day of the week for the current date:
```
BirtDateTime.weekDay( (BirtDateTime.today() )
```

### BirtDateTime.year

This function returns the four-digit year value for a given date. For example, if the date is 2009-01-19, the function returns 2009.

**Syntax**
```
integer BirtDateTime.year( date )
```

**Parameter**

**date**

A date object from which to get the year.

**Returns**

Integer. The four-digit year value for a given date.

**Examples**

The following example returns the year for each value in the HireDate field:
```
BirtDateTime.year( row["HireDate"] )
```

The following example returns the year for the current date:
```
BirtDateTime.year( (BirtDateTime.today())
```

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingReference.24.5.html

## Class BirtDuration

The BirtDuration class provides functions to get parts of time periods, or durations, used in XML documents. The durations are specified in the following form:
```
PnYnMnDTnHnMnS
```

where:
- P indicates the period (required)
- nY indicates the number of years
- nM indicates the number of months
- nD indicates the number of days
- T indicates the start of a time section (required if the duration includes hours, minutes, or seconds)
- nH indicates the number of hours
- nM indicates the number of minutes
- nS indicates the number of seconds

For example, the following value indicates a duration of 2 years, 3 months, and 5 days:
```
P2Y3M5D
```

The following value indicates a duration of 10 hours:
```
PT10H
```

The BirtDuration class is static. The application cannot create instances of the class.

### BirtDuration.add

This function adds two durations together, and returns the sum.

**Syntax**
```
string BirtDuration.add(string lexicalDuration1, string lexicalDuration2)
```

**Parameters**

**lexicalDuration1**

String. The first duration to add.

**lexicalDuration2**

String. The second duration to add.

**Returns**

String. The sum of the two input durations.

**Examples**

The following example adds two durations:
```
BirtDuration.add("P1Y3M", "P13M") // returns P2Y4M
```

### BirtDuration.addTo

This function adds a duration to a specified Date object.

**Syntax**
```
Date BirtDuration.add(string lexicalDuration, Date date)
```

**Parameters**

**lexicalDuration**

String. The duration to add.

**date**

Date object. The date and time to modify.

**Returns**

Date object. The date advanced by the duration.

**Examples**

The following example adds one year to today's date and time:
```
var today = new Date();
var annualDate = BirtDuration.addTo(today, "P1Y")
```

### BirtDuration.compare

This function tests if a duration is the same, greater than, or less than another duration.

**Syntax**
```
integer BirtDuration.compare(string lexicalDuration1, string lexicalDuration2)
```

**Parameters**

**lexicalDuration1**

String. The first duration to use in the comparison.

**lexicalDuration2**

String. The second duration to use in the comparison.

**Returns**

Integer. Partial order relation between the two durations. Returns 1 if the first duration is greater, 0 if they are equal and -1 if the second duration is greater.

**Examples**

The following expressions compare the lengths of specific durations:
```
BirtDuration.compare("P1Y", "P12M"); // returns 0
BirtDuration.compare( "P3M" , "P100D" ) // returns -1
BirtDuration.compare( "PT25H" , "P1D" ) // returns 1
```

### BirtDuration.day

This function returns the days value of a given duration.

**Syntax**
```
integer BirtDuration.day( string lexicalDuration )
```

**Parameter**

**lexicalDuration**

String. A duration from which to get the days value.

**Returns**

An integer that represents the days value of the specified duration.

**Examples**

The following examples show the day values returned for specific durations:
```
BirtDuration.day( "P1Y15DT12H" ) // returns 15
BirtDuration.day( "P5Y2M" ) // returns 0
```

### BirtDuration.getSign

This function returns the sign of a duration.

**Syntax**
```
integer BirtDuration.getSign( string lexicalDuration )
```

**Parameters**

**lexicalDuration**

String. The duration to analyze.

**Returns**

Integer. The sign of the duration as a multiplier. Returns 1 for a positive duration, -1 for a negative duration, and 0 for null or 0 value.

**Examples**

The following expression analyzes the sings of a specific duration:
```
BirtDuration.getSign("P0Y"); // returns 0
BirtDuration.getSign("-P8Y2M3D"); // returns -1
```

### BirtDuration.hour

This function returns the hours value of a given duration.

**Syntax**
```
integer BirtDuration.hour( string lexicalDuration )
```

**Parameter**

**lexicalDuration**

String. A duration from which to get the hours value.

**Returns**

An integer that represents the hours value of the specified duration.

**Examples**

The following examples show the hour values returned for specific durations:
```
BirtDuration.hour( "P1Y15DT12H" ) // returns 12
BirtDuration.hour( "P5Y2M" ) // returns 0
```

### BirtDuration.isLongerThan

This function tests if a duration is longer than another duration. Sometimes the order relationship between certain durations cannot be determined, for example, one month (P1M) and 30 days (P30D), or one year (P1Y) and 365 days (P365D). In cases such as these, the function returns false.

**Syntax**
```
boolean BirtDuration.isLongerThan( string lexicalDuration1, string lexicalDuration2 )
```

**Parameters**

**lexicalDuration1**

String. The first duration to use in the comparison.

**lexicalDuration2**

String. The second duration to use in the comparison.

**Returns**

Boolean. True if the first duration is longer than the second duration; returns false otherwise.

**Examples**

The following expressions compare the lengths of specific durations:
```
BirtDuration.isLongerThan( "P1Y3M" , "P13M" ) // returns true
BirtDuration.isLongerThan( "P2M" , "P62D" ) // returns false
BirtDuration.isLongerThan( "PT25H" , "P1D" ) // returns true
```

### BirtDuration.isShorterThan

This function tests if a duration is shorter than another duration. Sometimes the order relationship between certain durations cannot be determined, for example, one month (P1M) and 30 days (P30D), or one year (P1Y) and 365 days (P365D). In cases such as these, the function returns false.

**Syntax**
```
boolean BirtDuration.isShorterThan( string lexicalDuration1, string lexicalDuration2 )
```

**Parameters**

**lexicalDuration1**

String. The first duration to use in the comparison.

**lexicalDuration2**

String. The second duration to use in the comparison.

**Returns**

Boolean. True if the first duration is shorter than the second duration; returns false otherwise.

**Examples**

The following expressions compare the lengths of specific durations:
```
BirtDuration.isShorterThan( "P1Y3M" , "P13M" ) // returns false
BirtDuration.isShorterThan( "P2M" , "P62D" ) // returns false
BirtDuration.isShorterThan( "PT25H" , "P1D" ) // returns false
BirtDuration.isShorterThan( "P27D" , "P1M" ) // returns true
```

### BirtDuration.minute

This function returns the minutes value of a given duration.

**Syntax**
```
integer BirtDuration.minute( string lexicalDuration )
```

**Parameter**

**lexicalDuration**

String. A duration from which to get the minutes value.

**Returns**

Integer. A number that represents the minutes value of the specified duration.

**Examples**

The following examples show the minutes values returned for specific durations:
```
BirtDuration.minute( "P1Y15DT12H30M45S" ) // returns 30
BirtDuration.minute( "P5Y2M8DT15H" ) // returns 0
```

### BirtDuration.month

This function returns the months value of a given duration.

**Syntax**
```
integer BirtDuration.month( string lexicalDuration )
```

**Parameter**

**lexicalDuration**

String. A duration from which to get the months value.

**Returns**

Integer. A number that represents the months value of the specified duration.

**Examples**

The following examples show the month values returned for specific durations:
```
BirtDuration.month( "P1Y3M15DT12H30M45S" ) // returns 3
BirtDuration.month( "P5Y8DT15H" ) // returns 0
```

### BirtDuration.multiply

This function returns the product of a duration and a regular number.

**Syntax**
```
string BirtDuration.multiply( string lexicalDuration, integer factor )
```

**Parameter**

**lexicalDuration**

String. A duration to multiply.

**factor**

Integer. A regular number to multiply.

**Returns**

String. The product of the input duration and the factor.

**Examples**

The following examples show the products returned fora specific duration and factor:
```
BirtDuration.multiply( "P1Y3M15DT12H30M45S", 1)
// returns P1Y3M15DT12H30M45S
BirtDuration.multiply( "P5Y8DT15H", 0) // returns P0Y0DT0H
```

### BirtDuration.negate

This function returns the negative value of a duration.

**Syntax**
```
string BirtDuration.negate( string lexicalDuration )
```

**Parameter**

**lexicalDuration**

String. A duration to negate.

**Returns**

String. The negative value of the input duration.

**Examples**

The following examples show the negative result from a specific duration:
```
BirtDuration.negate( "P1Y3M15DT12H30M45S")
// returns -P1Y3M15DT12H30M45S
```

### BirtDuration.second

This function returns the seconds value of a given duration.

**Syntax**
```
integer BirtDuration.second( string lexicalDuration )
```

**Parameter**

**lexicalDuration**

String. A duration from which to get the seconds value.

**Returns**

Integer. A number that represents the seconds value of the specified duration.

**Examples**

The following examples show the seconds values returned for specific durations:
```
BirtDuration.second( "P1Y3M15DT12H30M45S" ) // returns 5
BirtDuration.second( "P5Y8DT15H" ) // returns 0
```

### BirtDuration.subtract

This function subtracts a duration from another duration.

**Syntax**
```
string BirtDuration.subtract( string lexicalDuration1, string lexicalDuration2 )
```

**Parameters**

**lexicalDuration1**

String. The duration to subtract from.

**lexicalDuration2**

String. The duration subtracted from lexicalDuration1.

**Returns**

String. The difference of the two input durations.

**Examples**

The following example subtracts two durations:
```
BirtDuration.subtract("P1Y3M", "P13M") // returns P0Y2M
```

### BirtDuration.timeInMills

This function returns the number of milliseconds in a given duration, from a specified start date. The number of milliseconds in a duration can change depending on the start date. For example, a duration of one month can be 28, 29, 30, or 31 days, depending on the start date. If the start date is January 1, the function calculates the milliseconds between January 1 and February 1 (excluding February 1), which equals 2678400000 millseconds or 31 days. If the start date is February 1, 2009 (a leap year), the function calculates the milliseconds between February 1 and March 1, which equals 2505600000 milliseconds or 29 days.

**Syntax**
```
Number BirtDuration.timeInMills( string lexicalDuration, Date startDate )
```

**Parameters**

**lexicalDuration**

String. A duration whose length in milliseconds to get.

**startDate**

Date object. Represents the start date.

**Returns**

Number object. The number of milliseconds in the specified duration.

**Examples**

The following examples show the number of milliseconds returned for specific durations and start dates:
```
BirtDuration.timeInMills( "P1Y3M10D" , "2009-01-01" ) // returns 40172400000
BirtDuration.timeInMills( "P1Y3M10D" , "2008-01-01" ) // returns 40258800000
BirtDuration.timeInMills( "PT6H45M20S" , "2009-01-01" ) // returns 24320000
```

### BirtDuration.year

This function returns the year value of a given duration.

**Syntax**
```
integer BirtDuration.year( string lexicalDuration )
```

**Parameter**

**lexicalDuration**

String. A duration from which to get the year value.

**Returns**

Integer. A number that represents the year value of the specified duration.

**Examples**

The following examples show the year values returned for specific durations:
```
BirtDuration.year( "P1Y3M15DT12H30M45S" ) // returns 1
BirtDuration.year( "P8DT15H" ) // returns 0
```

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingReference.24.6.html

## Class BirtMath

The BirtMath class provides functions to manipulate numeric data, for example, to add, subtract, multiple, divide, and round numbers. A number is a generic object that can be cast as another type in the Data Type field of the Edit Data Binding dialog. This class is static. The application cannot create instances of the class.

### BirtMath.add

This function returns the sum of two numbers.

**Syntax**
```
Number BirtMath.add( Number n1, Number n2 )
```

**Parameters**

**n1**

Number object. The first number to use in the calculation.

**n2**

The second number to use in the calculation.

**Returns**

Number object. The number that results from adding n1 and n2.

**Example**

The following example returns the sum of values in the SalesTotal and Shipping fields:
```
BirtMath.add( row["SalesTotal"], row["Shipping"] )
```

### BirtMath.ceiling

This function rounds a number up, away from 0, to the nearest specified multiple.

**Syntax**
```
Number BirtMath.ceiling( Number n, Number significance )
```

**Parameters**

**n**

Number object. The number to round up.

**significance**

Number object. The multiple to round n to.

**Returns**

Number object. A number that results from the rounding. If n is an exact multiple of significance, no rounding occurs.

**Examples**

BirtMath.ceiling( ) is commonly used to round up prices. For example, to avoid dealing with pennies, you can round prices in a Price field up to the nearest nickel with the following expression:
```
BirtMath.ceiling( row["Price"] , 0.05 )
```

If the Price value is 20.52, the expression returns 20.55.

The following expression rounds prices up to the nearest dime:
```
BirtMath.ceiling( row["Price"] , 0.1 )
```

If the Price value is 20.52, the expression returns 20.60. If the Price value is 20.40, the expression returns 20.40. No rounding occurs because 20.40 is a multiple of 0.1.

The following expression rounds prices up to the nearest dollar:
```
BirtMath.ceiling( row["Price"] , 1 )
```

If the Price value is 20.30, the expression returns 21.

### BirtMath.divide

This function returns the result of dividing one number by another.

**Syntax**
```
Number BirtMath.divide( Number dividend, Number divisor )
```

**Parameters**

**dividend**

Number object. The number to be divided.

**divisor**

Number object. The number by which dividend is divided.

**Returns**

Number object. A number that results from dividing dividend by divisor.

**Examples**

The following example shows the results of dividing specific numbers:
```
BirtMath.divide( 10, 2 ) // returns 5
BirtMath.divide( 2, 10) // returns 0.2
```

The following example returns the result of dividing values in the Total field by values in the Quantity field:
```
BirtMath.divide( row["Total"], row["Quantity"] )
```

### BirtMath.mod

This function returns the remainder after a number is divided by a divisor.

**Syntax**
```
Number BirtMath.mod( Number number, Number divisor )
```

**Parameters**

**number**

Number object. The number to be divided.

**divisor**

Number object. The number by which the first number is divided. You must specify a non-zero number.

**Returns**

The remainder after number is divided by divisor.

**Examples**

The following examples shows the results that the function returns for specific numbers:
```
BirtMath.mod( 10, 3 ) // returns 1
BirtMath.mod( 10, 5 ) // returns 0
BirtMath.mod( 10, 6 ) // returns 4
```

The following example checks if numbers in the Grade field are odd or even. When the divisor is 2, the function returns 0 for even numbers, and 1 for odd numbers.
```
BirtMath.mod( row["Grade"], 2 )
```

### BirtMath.multiply

This function returns the multiplication of two numbers.

**Syntax**
```
Number BirtMath.multiply( Number n1, Number n2 )
```

**Parameters**

**n1**

Number object. The first number to use in the calculation.

**n2**

Number object. The second number to use in the calculation.

**Returns**

Number object. A number that results from multiplying n1 and n2.

**Example**

The following example returns the result of multiplying values in the QuantityOrdered and PriceEach fields:
```
BirtMath.multiply( row["QuantityOrdered"], row["PriceEach"] )
```

### BirtMath.round

This function rounds a number to a specified number of digits.

**Syntax**
```
Number BirtMath.round( Number number, Number dec )
```

**Parameters**

**number**

Number object. The number to round.

**dec**

Number object. The number of digits to round number to. If you omit this argument, the function assumes 0.

**Returns**

Number object. A number rounded to a specified number of digits.

**Examples**

The following examples shows the results that the function returns for specific numbers:
```
BirtMath.round( 1545.50 ) // returns 1546
BirtMath.round( 1545.56, 1 ) // returns 1545.6
BirtMath.round( 1545.23, 1 ) // returns 1545.2
BirtMath.round( 1545.50, -1 ) // returns 1550
```

The following example rounds the values in the PriceEstimate field to return an integer:
```
BirtMath.round( row["PriceEstimate"], 0 )
```

### BirtMath.roundDown

This function rounds a number down to a specified number of digits.

**Syntax**
```
Number BirtMath.roundDown( Number number, Number dec )
```

**Parameters**

**number**

Number object. The number to round.

**dec**

Number object. The number of digits to round number down to. If you omit this argument, the function assumes 0.

**Returns**

Number object. A number rounded down to a specified number of digits.

**Examples**

The following examples shows the results that the function returns for specific numbers:
```
BirtMath.roundDown( 1545.50 ) // returns 1545
BirtMath.roundDown( 1545.56, 1 ) // returns 1545.5
BirtMath.roundDown( 1545.23, 1 ) // returns 1545.2
BirtMath.roundDown( 1545.50, -1 ) // returns 1540
```

The following example rounds down the values in the PriceEstimate field to return an integer:
```
BirtMath.roundDown( row["PriceEstimate"], 0 )
```

### BirtMath.roundUp

This function rounds a number up to a specified number of digits.

**Syntax**
```
Number BirtMath.roundUp( Number number, Number dec )
```

**Parameters**

**number**

Number object. The number to round up.

**dec**

Number object. The number of digits to round number up to. If you omit this argument, the function assumes 0.

**Returns**

Number object. A number rounded up to a specified number of digits.

**Examples**

The following examples shows the results that the function returns for specific numbers:
```
BirtMath.roundUp( 1545.50 ) // returns 1546
BirtMath.roundUp( 1545.56, 1 ) // returns 1545.6
BirtMath.roundUp( 1545.23, 1 ) // returns 1545.3
BirtMath.roundUp( 1545.50, -1 ) // returns 1550
```

The following example rounds up the values in the PriceEstimate field to return an integer:
```
BirtMath.roundUp( row["PriceEstimate"], 0 )
```

### BirtMath.safeDivide

This function returns the result of dividing one number by another, preventing a division by zero condition.

**Syntax**
```
Number BirtMath.safeDivide( Number dividend, Number divisor, object ifZero )
```

**Parameters**

**dividend**

Number object. The number to be divided.

**divisor**

Number object. The number by which dividend is divided.

**ifZero**

Object. The value to return when divisor is zero.

**Returns**

Number object. Number object. A number that results from dividing dividend by divisor.

**Examples**

The following example shows the results that the function returns for specific numbers:
```
BirtMath.safeDivide( 10, 2, 0 ) // returns 5
BirtMath.safeDivide( 10, 0, 0 ) // returns 0
```

The following example returns the result of dividing values in the Revenue field by values in the Volume field. If the Volume value is 0, the function returns 0.
```
BirtMath.safeDivide( row["Revenue"], row["Volume"], 0 )
```

### BirtMath.subtract

This function returns the result of subtracting one number from another.

**Syntax**
```
Number BirtMath.subtract( Number n1, Number n2 )
```

**Parameters**

**n1**

Number object. The number from which to subtract.

**n2**

Number object. The number to subtract from n1.

**Returns**

Number object. A number that results from subtracting n2 from n1.

**Example**

The following example shows the results of subtracting specific numbers:
```
BirtMath.subtract( 12, 4 ) // returns 8
BirtMath.subtract( 4, 12) // returns -8
```

The following example returns the result of subtracting values in the Discount field from values in the Total field:
```
BirtMath.subtract( row["Total"], row["Discount"] )
```

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingReference.24.7.html

## Class BirtStr

The BirtStr class provides functions to manipulate strings, for example, to concatenate strings, trim extra spaces, get parts of a string, and display strings in lower or upper case. This class is static. The application cannot create instances of the class.

### BirtStr.charLength

This function returns the length of a given string.

**Syntax**
```
integer BirtStr.charLength( string source )
```

**Parameter**

**source**

String. The string to evaluate.

**Returns**

Integer. The number of characters in the specified string.

**Examples**

The following example returns the length of a specific string:
```
BirtStr.charLength( "Julie Murphy" ) // returns 12
```

The following example returns the length of each value in the CustomerName field:
```
BirtStr.charLength( row["CustomerName"] )
```

### BirtStr.concat

This function returns the string that results from concatenating specified strings.

**Syntax**
```
string BirtStr.concat( string source1, ..., sourceN )
```

**Parameter**

**source1, ..., sourceN**

String. The strings to concatenate.

**Returns**

String. The string that results from concatenating a series of strings.

**Example**

The following example returns a full address by concatenating values from multiple fields:
```
BirtStr.concat( row["AddressLine1"], ", ", row["AddressLine2"], ", ", row["City"], " ", row["PostalCode"], "row["State"], ", ", row["Country"] )
```

### BirtStr.indexOf

This function returns the position of a specified substring in a given string.

**Syntax**
```
integer BirtStr.indexOf( sring target, string source, integer start )
```

**Parameters**

**target**

String. The substring to search for. The search is case-sensitive.

**source**

String. The string in which to look for a specified substring.

**start**

Integer. Optional. The position in the source string where the search starts. If you omit this argument, the function starts the search from the first character of the string.

**Returns**

Integer. The numerical position of the substring in the string. The first character of a string starts at 0. If the substring is not found, the function returns -1.

**Examples**

The following example returns the numeric position of specified characters in specific strings:
```
BirtStr.indexOf( " ", "Julie Murphy" ) // returns 5
BirtStr.indexOf( "-", "ModelA-1234-567" ) // returns 6
BirtStr.indexOf( "-", "ModelA-1234-567", 7 ) // returns 11
```

The following example uses BirtStr.indexOf( ) in conjunction with BirtStr.left( ) to display the characters that precede the space character in a customer name. The BirtStr.left( ) function extracts a substring of a specified length, starting from the first character. In this example, the length of the substring to display is equal to the numerical position of the space character.
```
spaceCharPosition = BirtStr.indexOf( " ", row["customerName"] );
displayFirstName = BirtStr.left( row["customerName"], spaceCharPosition );
```

If the customer name is Julie Murphy, the expression returns Julie.

### BirtStr.left

This function extracts a substring of a specified length from a string, starting from the left-most, or first, character.

**Syntax**
```
string BirtStr.left( string source, integer n )
```

**Parameters**

**source**

String. The string from which to extract a substring.

**n**

Integer. The number of characters to extract, starting from the first character.

**Returns**

Sring. A substring of a specific length.
- If you omit n, the number of characters to extract, the function returns the first character only.
- If n is zero, the function returns an empty string.
- If n is greater than the length of the string, the function returns the entire string.

**Examples**

The following example returns substrings of various lengths from specific strings:
```
BirtStr.left( "Julie Murphy", 5 ) // returns Julie
BirtStr.left( "Julie Murphy", 12 ) // returns Julie Murphy
```

The following example uses BirtStr.indexOf( ) in conjunction with BirtStr.left( ) to display the characters that precede the space character in a customer name. The BirtStr.left( ) function extracts a substring of a specified length, starting from the first character. In this example, the length of the substring to display is equal to the numerical position of the space character.
```
spaceCharPosition = BirtStr.indexOf( " ", row["customerName"] );
displayFirstName = BirtStr.left( row["customerName"], spaceCharPosition );
```

If the customer name is Julie Murphy, the expression returns Julie.

### BirtStr.right

This function extracts a substring of a specified length from a string, starting from the right-most, or last, character.

**Syntax**
```
String BirtStr.right( String source, integer n )
```

**Parameters**

**source**

String. The string from which to extract a substring.

**n**

Integer. The number of characters to extract, starting from the last character.

**Returns**

String. A substring of a specific length.
- If you omit n, the number of characters to extract, the function returns the last character only.
- If n is zero, the function returns an empty string.
- If n is greater than the length of the string, the function returns the entire string.

**Examples**

The following example returns substrings of various lengths from specific strings:
```
BirtStr.right( "Julie Murphy", 6 ) // returns Murphy
BirtStr.right( "Julie Murphy", 12 ) // returns Julie Murphy
```

The following example uses BirtStr.right( ) in conjunction with the BirtStr.indexOf( ) and BirtStr.charLength( ) functions to display the characters that appear after the space character in a customer name. This example assumes that the number of characters after the hyphen varies. Therefore, the length of the entire string (returned by BirtStr.charLength( )) minus the length up to the hyphen (returned by BirtStr.indexOf( )) is the number of characters to display.
```
spaceCharPosition = BirtStr.indexOf( " ", row["customerName"] );
displayLastName = BirtStr.right( row["customerName"], (BirtStr.charLength( row["customerName"] - (spaceCharPosition + 1)) )
```

If the customer name is Julie Murphy, the expression returns Murphy. If the customer name is Kwai Li, the expression returns Li.

### BirtStr.search

This function returns the position of a specified substring in a given string. The substring can contain wildcard characters.

**Syntax**
```
integer BirtStr.search( string pattern, string source, integer index )
```

**Parameters**

**pattern**

String. The string pattern to search for. The search is case-insensitive. You can use the following wildcard characters in a pattern:
- An asterisk ( * ) matches zero or more characters, including spaces. For example, t*n matches tn, tin, and teen.
- A question mark (?) matches exactly one character. For example, t?n matches tan, ten, tin, and ton. It does not match teen or tn.

To match a literal asterisk or question mark in a string, precede those characters with two backslash characters (\\). For example, to find the substring R*10, use the following string pattern:
```
"R\\*10"
```

**source**

String. The string in which to look for a specified substring.

**index**

Integer. Optional. The position in the source string where the search starts. If you omit this argument, the function starts the search from the first character of the string.

**Returns**

Integer. The numerical position of the substring in the string. The first character of a string starts at 0. If the substring is not found, the function returns -1.

**Examples**

The following example returns the numeric position of specified string patterns in specific strings:
```
BirtStr.search( "XM?", "XMS-ModelA-1234-567" ) // returns 0
BirtStr.search( "ModelA*", "XMS-ModelA-1234-567" ) // returns 4
BirtStr.search( "-", "XMS-ModelA-1234-567", 4 ) // returns 10
```

The following example searches for the string pattern, S*A, in each value in the ProductCode field. If the product code is KBS5412A, the expression returns 2.
```
BirtStr.search( "S*A", row["ProductCode"] )
```

The following example uses BirtStr.search( ) in conjunction with BirtStr.left( ) to display the characters that precede the string pattern, -Model*, in a product name. The BirtStr.left( ) function extracts a substring of a specified length, starting from the first character. In this example, the length of the substring to display is equal to the numerical position of the string pattern.
```
stringPatternPosition = BirtStr.search( "-Model*", row["productName"] );
displayString = BirtStr.left( row["productName"], stringPatternPosition );
```

If the product name is XMS-ModelA-1234, the expression returns XMS.

### BirtStr.toLower

This function converts all letters in a string to lowercase.

**Syntax**
```
string BirtStr.toLower( string source )
```

**Parameter**

**source**

String. The string to convert to lowercase.

**Returns**

String. The specified string in all lowercase letters

**Example**

The following example displays all the values in the productLine field in lowercase:
```
BirtStr.toLower( row["productLine"] )
```

### BirtStr.toUpper

This function converts all letters in a string to uppercase.

**Syntax**
```
string BirtStr.toUpper( string source )
```

**Parameter**

**source**

String. The string to convert to uppercase.

**Returns**

String. The specified string in all uppercase letters

**Example**

The following example displays all the values in the customerName field in uppercase:
```
BirtStr.toUpper( row["customerName"] )
```

### BirtStr.trim

This function returns a string with all leading and trailing blank characters removed. It does not remove blank characters between words.

**Syntax**
```
string BirtStr.trim( string source )
```

**Parameter**

**source**

String. The string from which to remove leading and trailing blank characters.

**Returns**

String. A string with all leading and trailing blank characters removed.

**Example**

The following example uses BirtStr.trim( ) to remove all leading and trailing blank characters from values in the FirstName and LastName data fields.
```
BirtStr.trim( row["FirstName"]) + " " + BirtStr.trim(row["LastName"] )
```

### BirtStr.trimLeft

This function returns a string with all leading and trailing blank characters removed. It does not remove blank characters between words.

**Syntax**
```
string BirtStr.trimLeft( string source )
```

**Parameter**

**source**

String. The string from which to remove leading blank characters.

**Returns**

String. A string with all leading blank characters removed.

**Example**

The following example concatenates a literal string with each value in the customerName field. BirtStr.trimLeft( ) removes all blank characters preceding the customerName value so that there are no extra blank characters between the literal string and the customerName value.
```
"Customer name: " + BirtStr.trimLeft( row["customerName"] )
```

### BirtStr.trimRight

This function returns a string with all trailing blank characters removed. It does not remove blank characters between words.

**Syntax**
```
string BirtStr.trimRight( string source )
```

**Parameter**

**source**

String. The string from which to remove trailing blank characters.

**Returns**

String. A string with all trailing blank characters removed.

**Example**

The following example concatenates each value in the Comment field with a semicolon, then with a value in the Action field. BirtStr.trimRight( ) removes all blank characters after the Comment value so that there are no extra blank characters between the Comment string and the semicolon.
```
BirtStr.trimRight( row["Comment"]) + "; " + row["Action"] )
```

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingReference.24.8.html

## Class Finance

The Finance class is a BIRT-provided JavaScript class that provides a set of static financial functions that you can use to perform a variety of common business computations. Financial values can be represented as a float value. The application cannot create an instance of this class.

### Finance.ddb

This function returns the depreciation of an asset for a given, single period using the double-declining balance method. Double-declining balance depreciation is an accelerated method of depreciation that results in higher depreciation charges and greater tax savings in the earlier years of the useful life of a fixed asset than are given by the straight-line depreciation method (SLN), where charges are uniform throughout.

The function uses the following formula for depreciation over a single period:
```
depreciation = (( initialCost - totalDepreciationFromPriorPeriods) * 2) / assetLifespan
```

The following rules apply:
- assetLifespan and singlePeriod must both be expressed in terms of the same units of time.
- All parameters must be positive numbers.

**Syntax**
```
double ddb( double cost, double salvage, double life, integer period )
```

**Parameters**

**initial**

Double. Numeric expression that specifies the initial cost of the asset.

**salvage**

Double. Numeric expression that specifies the value of the asset at the end of its useful life.

**life**

Double. Numeric expression that specifies the length of the useful life of the asset. You must provide this value in the same units of measure as singlePeriod. For example, if singlePeriod represents a month, then assetLifespan must be expressed in months.

**period**

Integer. Numeric expression that specifies the period for which you want DDB to calculate the depreciation. You must provide this value in the same units of measure as assetLifespan. For example, if assetLifespan is expressed in months, then singlePeriod must represent a period of one month.

**Returns**

Double.

**Example**

The following example calculates the depreciation for the first year under the double-declining balance method for a new machine purchased at $1400, with a salvage value of $200, and a useful life estimated at 10 years. The result ($280) is assigned to the variable Year1Deprec:
```
Year1Deprec = Finance.ddb(1400, 200, 10, 1)
```

**See also**

Finance.sln function

Finance.syd function

### Finance.fv

This function returns the future value of an annuity based on periodic constant payments, and on an unvarying interest rate. An annuity is a series of cash payments, constant in value, made over a period of time. An annuity can be an investment, such as a monthly savings plan, or a loan, such as a home mortgage. The future value of an annuity is the cash balance you want after you have made your final payment.

For example, if you set up a savings plan with a goal of having $75,000 in 18 years to pay for your child's education, the future value of the plan is $75,000.

Or if you take out a loan for $11,000, the future value of the loan is $0.00, as it is for any typical loan.

The following rules apply:
- ratePerPeriod, numberPayPeriods, and eachPmt must all be expressed in terms of the same units, such as weekly, monthly, or yearly.
- You must express cash paid out, such as deposits to savings, using negative numbers, and cash received, such as dividend checks, using positive numbers.

**Syntax**
```
double fv( double rate, integer nPer, double pmt, double pvalue, integer due )
```

**Parameters**

**rate**

Double numeric expression that specifies the interest rate that accrues per period. You must provide this value in the same units of measure as numberPayPeriods. For instance, if numberPayPeriods is expressed in months, then ratePerPeriod must be expressed as a monthly rate.

**nPer**

Integer that specifies the total number of payment periods in the annuity. You must provide this value in the same units of measure as ratePerPeriod. For instance, if ratePerPeriod is expressed as a monthly rate, then numberPayPeriods must be expressed in months.

**pmt**

Double numeric expression that specifies the amount of each payment. You must provide this value in the same units of measure as ratePerPeriod. For instance, if ratePerPeriod is expressed in months, then eachPmt must be expressed as a monthly payment.

**pvalue**

Double numeric expression that specifies the value today of a future payment, or stream of payments. For example, if you put $23.94 in the bank today and leave it there for 15 years at an interest rate of 10% compounded annually, you end up with about $100. The present value of that $100 is approximately $23.94.

**due**

Integer that specifies whether each payment is made at the beginning (1), or at the end (0) of each period. This value must be 0 or 1.

**Returns**

Double

**Example**

The following example assumes you deposit $10,000 in a savings account for your daughter when she is born. If the account pays 5.7% compounded daily, how much will she have for college in 18 years? The answer, $27,896.60, is assigned to the variable TotalValue:
```
TotalValue = Finance.fv(0.057/365, 18*365, 0, -10000, 1)
```

The following example is almost the same as the previous one. In this one, however, assume that the interest is compounded monthly instead of daily, and that you have decided to make an additional monthly deposit of $55 into the account. The future value assigned to TotalValue in this case is $48,575.82:
```
TotalValue = Finance.fv(0.057/12, 18*12, -55, -10000, 1)
```

**See also**

Finance.ipmt function

Finance.nper function

Finance.pmt function

Finance.ppmt function

Finance.pv function

Finance.rate function

### Finance.ipmt

Returns the interest payment for a given period of an annuity, based on periodic, constant payments, and on an unvarying interest rate. An annuity is a series of cash payments, constant in value, made over a period of time. An annuity can be an investment, such as a monthly savings plan, or a loan, such as a home mortgage. Each payment consists of two components, principal and interest. iPmt returns the interest component of the payment.

The following rules apply:
- ratePerPeriod and numberPayPeriods must be expressed in terms of the same units, such as weekly, monthly, or yearly.
- You must express cash paid out, such as deposits to savings, using negative numbers, and cash received, such as dividend checks, using positive numbers.

**Syntax**
```
double ipmt( double rate, integer per, integer nPer, double pmt, double pvalue, double fvalue, integer due )
```

**Parameters**

**rate**

Double numeric expression that specifies the interest rate that accrues per period. You must provide this value in the same units of measure as numberPayPeriods. For example, if numberPayPeriods is expressed in months, then ratePerPeriod must be expressed as a monthly rate.

**per**

Integer that specifies the particular period for which you want to determine how much of the payment for that period represents interest. You must provide this value in the range 1 through numberPayPeriods.

**nPer**

Integer that specifies the total number of payment periods in the annuity. You must provide this value in the same units of measure ratePerPeriod For example, if ratePerPeriod is expressed as a monthly rate, then numberPayPeriods must be expressed in months.

**pvalue**

Double numeric expression that specifies the value today of a future payment or stream of payments. For example, if you put $23.94 in the bank today and leave it there for 15 years at an interest rate of 10% compounded annually, you end up with about $100. In this case, the present value of that $100 is approximately $23.94.

**fvalue**

Double numeric expression that specifies the cash balance you want after you have made your final payment. For example:
- You set up a savings plan with a goal of having $75,000 in 18 years to pay for your child's education. For this plan, the future value is $75,000.
- You take out a loan for $11,000. The future value is $0.00, as it is for any typical loan.

**due**

Integer that specifies whether each payment is made at the beginning (1) or at the end (0) of each period. This value must be 0 or 1.

**Returns**

Double.

**Example**

The following example assumes you are making monthly payments the first of each month on a loan of $20,000, over 36 months, at an APR of 11.5%. How much of your 5th payment represents interest? The answer, $171.83, is assigned to Interest5:
```
Interest5 = Finance.ipmt(.115/12, 5, 36, -20000, 0, 1)
```

**See also**

Finance.fv function

Finance.nper function

Finance.pmt function

Finance.ppmt function

Finance.pv function

Finance.rate function

### Finance.irr

This function returns the internal rate of return for a series of periodic cash flows, payments, and receipts in an existing array. The internal rate of return is the interest rate for an investment consisting of payments and receipts that occur at regular intervals. The cash flow for each period does not need to be constant, as it does for an annuity.

IRR is closely related to the net present value function, NPV, because the rate of return calculated by IRR is the interest rate corresponding to a net present value of zero. IRR calculates by iteration. Starting with the value of , it repeats the calculation until the result is accurate to within 0.00001 percent. If it cannot determine a result after 20 iterations, the function fails.

The following rules apply:
- You must express cash paid out, such as deposits to savings, using negative numbers, and cash received, such as dividend checks, using positive numbers.
- cashArray must contain at least one negative and one positive number.
- In cases where you have both a positive cash flow, or income, and a negative one, or payment, for the same period, use the net flow for that period.
- If no cash flow or net cash flow occurs for a particular period, you must type 0 (zero) as the value for that period.

The following tips can be useful:
- Because IRR uses the order of values within the array to interpret the order of payments and receipts, be sure to type your payment and receipt values in the correct sequence.
- If IRR fails, try a different value for startingGuess.

**Syntax**
```
double irr( double[ ] cash, double intrate)
```

**Parameters**

**cash**

Array of double values that specify the name of an existing array of Doubles representing cash flow values. cashArray must contain at least one positive value, or receipt, and one negative value, or payment.

**s**

Double numeric expression that specifies the value you estimate internal rate of return will be. In most cases, this is 0.1, or 10 percent.

**Returns**

Double

**Example**

The following example assumes you have filled the array myArray with a series of cash flow values. The internal rate of return is assigned to the variable IRRValue:
```
IRRValue = Finance.irr( myArray, .1 )
```

**See also**

Finance.mirr function

Finance.npv function

Finance.rate function

### Finance.mirr

This function returns the modified internal rate of return for a series of periodic cash flows, or payments and receipts, in an existing array. The modified internal rate of return is the internal rate of return (IRR) when payments and receipts are financed at different rates. MIRR takes into account both the cost of the investment, or the financeRate, and the interest rate received on the reinvestment of cash, or the reinvestmentRate.

The following rules apply:
- You must express cash paid out, such as deposits to savings, using negative numbers, and cash received, such as dividend checks, using positive numbers.
- cashArray must contain at least one negative and one positive number.
- In cases where you have both a positive cash flow, or income, and a negative one, or payment, for the same period, use the net flow for that period.
- If no cash flow or net cash flow occurs for a particular period, you must type 0 (zero) as the value for that period.

Because MIRR uses the order of values within the array to interpret the order of payments and receipts, be sure to type payment and receipt values in the correct sequence.

**Syntax**
```
double mirr( double[ ] arptr, double frate, double rrate)
```

**Parameters**

**arptr**

Array of Doubles that specifies the name of an existing array of cash flow values. Array must contain at least one positive value, or receipt, and one negative value, or payment.

**frate**

Double numeric expression that specifies the interest rate paid as the cost of financing. Must be a decimal value that represents a percentage.

**rrate**

Double numeric expression that specifies the interest rate received on gains from cash reinvestment. Must be a decimal value that represents a percentage.

**Returns**

Double.

**Example**

The following example assumes you have filled the array myArray with a series of cash flow values. If the interest rate you pay for financing is 12%, and the rate your earn on income is 11.5%, what is the modified internal rate of return? The answer is assigned to the variable MIRRValue:
```
MIRRValue = Finance.mirr( myArray, 0.12, 0.115 )
```

**See also**

Finance.irr function

Finance.rate function

### Finance.nper

Returns the number of periods for an annuity based on periodic, constant payments, and on an unvarying interest rate. An annuity is a series of cash payments, constant in value, made over a period of time. An annuity can be an investment, such as a monthly savings plan, or a loan, such as a home mortgage.

The following rules apply:
- ratePerPeriod and eachPmt must be expressed in terms of the same units, such as weekly, monthly, or yearly.
- You must express cash paid out, such as deposits to savings, using negative numbers, and cash received, such as dividend checks, using positive numbers.

**Syntax**
```
double nper( double rate, double pmt, double pvalue, double fvalue, integer due )
```

**Parameters**

**rate**

Double numeric expression that specifies the interest rate that accrues per period. You must provide this value in the same units of measure as eachPmt. For instance, if eachPmt is expressed as a monthly payment, then ratePerPeriod must be expressed as the monthly interest rate.

**pmt**

Double numeric expression that specifies the amount of each payment. You must provide this value in the same units of measure as ratePerPeriod. For instance, if ratePerPeriod is expressed in months, then eachPmt must be expressed as a monthly payment.

**pvalue**

Double numeric expression that specifies the value today of a future payment or of a stream of payments. For example, if you put $23.94 in the bank today and leave it there for 15 years at an interest rate of 10% compounded annually, you will end up with about $100. In this case, the present value of that $100 is approximately $23.94.

**fvalue**

Double numeric expression that specifies the cash balance you want after you have made your final payment. For example:
- You set up a savings plan with a goal of having $75,000 in 18 years to pay for your child's education. For this plan, the future value is $75,000.
- You take out a loan for $11,000. The future value is $0.00, as it is for any typical loan.

**due**

Integerthat specifies whether each payment is made at the beginning (1), or at the end (0) of each period. This value must be 0 or 1.

**Returns**

Double.

**Example**

The following example assumes you are making monthly payments at the first of each month on a loan of $20,000, at an APR of 11.5%. If each payment is $653.26, how many payments will you have to make to finish paying off the loan? The answer, 36, is assigned to the variable NumPeriods.
```
NumPeriods = Finance.nper(.115/12, -653.26, 20000, 0, 1)
```

**See also**

Finance.fv function

Finance.ipmt function

Finance.pmt function

Finance.ppmt function

Finance.pv function

Finance.rate function

### Finance.npv

This function returns the net present value of a varying series of periodic cash flows, both positive and negative, at a given interest rate. While PV determines the present value of a series of constant payments, NPV does the same for a series of varying payments. Net present value is the value in today's dollars of all future cash flows associated with an investment minus any initial cost. In other words, it is that lump sum of money that would return the same profit or loss as the series of cash flows in question, if the lump sum were deposited in a bank today and left untouched to accrue interest at the rate given by  for the same period of time contemplated by the cash flow stream.

The following rules apply:
- The NPV investment begins one period before the date of the first cash flow value and ends with the last cash flow value in the array.
- If your first cash flow occurs at the beginning of the first period, its value must be added to the value returned by NPV and must not be included in the cash flow values of cashArray.
- You must express cash paid out, such as deposits to savings, using negative numbers, and cash received, such as dividend checks, using positive numbers.
- cashArray must contain at least one negative and one positive number.
- In cases where you have both a positive cash flow, or income, and a negative one, or payment, for the same period, use the net flow for that period.
- If no cash flow or net cash flow occurs for a particular period, you must supply 0 (zero) as the value for that period.

Because NPV uses the order of values within the array to interpret the order of payments and receipts, be sure to supply your payment and receipt values in the correct sequence.

**Syntax**
```
double npv( double rate, double[ ] arptr )
```

**Parameters**

**rate**

Double numeric expression that specifies the discount rate over the length of the period. You must express this value as a decimal.

**arptr**

Array of doubles that specifies the name of an existing array of cash flow values. Array must contain at least one positive value, receipt, and one negative value, payment.

**Returns**

Double.

**Example**

The following example assumes you have filled the array myArray with a series of cash flow values, and that the interest rate is 11%. What is the net present value? The answer is assigned to the variable NetPValue:
```
NetPValue = Finance.npv( .11, MyArray )
```

### Finance.percent

This function computes the percentage of two numbers. This function handles the two key housekeeping tasks associated with computing percents: handling zero in the numerator and handling null values.

**Syntax**
```
double percent( double denom, double num, double valueIfZero )
```

**Parameters**

**denom**

Double. The denominator. The argument must contain a numeric value.

**num**

Double. The numerator. The argument must contain a numeric value. The value can be zero.

**valueIfZero**

Double. The percent value to return if the numerator is zero. The default is null.

**Returns**

The ratio of the two numbers expressed as a percentage. Returns 0 if the numerator is zero. Returns null if either of the two arguments are null.

**Example**
```
pct = Finance.percent( 20, 50 ) // returns 40
pct = Finance.percent( 20, 0 ) // returns 0
```

### Finance.pmt

Returns the payment for an annuity, based on periodic, constant payments, and on an unvarying interest rate. An annuity is a series of cash payments, constant in value, made over a period of time. An annuity can be an investment, such as a monthly savings plan, or a loan, such as a home mortgage.

The following rules apply:
- ratePerPeriod and numberPayPeriods must be expressed in terms of the same units, such as weekly, monthly, or yearly.
- You must express cash paid out, such as deposits to savings, using negative numbers, and cash received (such as dividend checks) using positive numbers.

**Syntax**
```
double pmt( double rate, integer nPer, double pvalue, double fvalue, integer due )
```

**Parameters**

**rate**

Double numeric expression that specifies the interest rate that accrues per period. You must provide this value in the same units of measure as ratePerPeriod. For instance, if numberPayPeriods is expressed in months, then ratePerPeriod must be expressed as a monthly rate.

**nPer**

Integer that specifies the total number of payment periods in the annuity. You must provide this value in the same units of measure as ratePerPeriod. For instance, if ratePerPeriod is expressed as a monthly rate, then numberPayPeriods must be expressed in months.

**pvalue**

Double numeric expression that specifies the value in today's dollars of a future payment, or stream of payments. For example, if you put $23.94 in the bank today and leave it there for 15 years at an interest rate of 10% compounded annually, you end up with about $100. In this case, the present value of that $100 is approximately $23.94.

**fvalue**

Double numeric expression that specifies the cash balance you want after you have made your final payment. For example:
- You set up a savings plan with a goal of having $75,000 in 18 years to pay for your child's education. For this plan, the future value is $75,000.
- You take out a loan for $11,000. The future value is $0.00, as it is for any typical loan.

**due**

Integer that specifies whether each payment is made at the beginning (1), or at the end (0) of each period. This value must be a 0 or 1.

**Returns**

Double.

**Example**

The following example assumes you are making monthly payments the first of each month on a loan of $20,000, over 36 months, at an APR of 11.5%. How much will each of your payments be? The answer, $653.26, is assigned to PaymentAmt.
```
PaymentAmt = Finance.pmt(.115/12, 36, -20000, 0, 1)
```

**See also**

Finance.fv function

Finance.ipmt function

Finance.nper function

Finance.ppmt function

Finance.pv function

Finance.rate function

### Finance.ppmt

Returns the principal payment for a given period of an annuity, based on periodic, constant payments, and on an unvarying interest rate. An annuity is a series of cash payments, constant in value, made over a period of time. An annuity can be an investment, such as a monthly savings plan, or a loan, such as a home mortgage. Each payment in an annuity consists of two components: principal and interest. ppmt returns the principal component of the payment.

The following rules apply:
- ratePerPeriod and numberPayPeriods must be expressed in terms of the same units such as weeks, months or years.
- You must express cash paid out, such as deposits to savings, using negative numbers, and cash received, such as dividend checks, using positive numbers.

**Syntax**
```
double ppmt( double rate, integer per, integer nPer, double pmt, double pvalue, double fvalue, integer due )
```

**Parameters**

**rate**

Double numeric expression that specifies the interest rate that accrues per period. You must provide this value in the same units of measure as nPer. For instance, if nPer is expressed in months, then rate must be expressed as a monthly rate.

**per**

Integerthat specifies the particular period for which you want to determine how much of the payment for that period represents interest. This value must be in the range 1 through nPer.

**nPer**

Integer that specifies the total number of payment periods in the annuity. You must provide this value in the same units of measure as rate. For instance, if rate is expressed as a monthly rate, then nPer must be expressed in months.

**pvalue**

Double numeric expression that specifies the value today of a future payment, or stream of payments. For example, if you put $23.94 in the bank today and leave it there for 15 years at an interest rate of 10% compounded annually, you end up with about $100. In this case, the present value of that $100 is approximately $23.94.

**fvalue**

Double numeric expression that specifies the cash balance you want after you have made your final payment. For example:
- You set up a savings plan with a goal of having $75,000 in 18 years to pay for your child's education. For this plan, the future value is $75,000.
- You take out a loan for $11,000. The future value is $0.00, as it is for any typical loan.

**due**

Integer that specifies whether each payment is made at the beginning (1), or at the end (0) of each period. This value must be a 0 or 1.

**Returns**

Double.

**Example**

The following example assumes you are making monthly payments at the first of each month on a loan of $20,000, over 36 months, at an APR of 11.5%. How much of your 5th payment represents principal? The answer, $481.43, is assigned to Principal5:
```
Principal5 = Finance.ppmt(.115/12, 5, 36, -20000, 0, 1)
```

**See also**

Finance.fv function

Finance.ipmt function

Finance.nper function

Finance.pmt function

Finance.pv function

Finance.rate function

### Finance.pv

This function returns the present value of an annuity based on periodic, constant payments to be paid in the future, and on an unvarying interest rate. An annuity is a series of cash payments, constant in value, made over a period of time. An annuity can be an investment, such as a monthly savings plan, or a loan, such as a home mortgage. The present value is the value today of a future payment, or of a stream of payments structured as an annuity.

For example, if you put $23.94 in the bank today and leave it there for 15 years at an interest rate of 10% compounded annually, you end up with about $100. So, the present value of that $100 is approximately $23.94.

The following rules apply:
- ratePerPeriod and numberPayPeriods must be expressed in terms of the same units, weekly, monthly, or yearly.
- You must express cash paid out, such as deposits to savings, using negative numbers, and cash received, such as dividend checks, using positive numbers.

**Syntax**
```
double pv( double rate, integer nPer, double pmt, double fvalue, integer due)
```

**Parameters**

**rate**

Double numeric expression that specifies the interest rate that accrues per period. You must provide this value in the same units of measure as nPer. For instance, if nPer is expressed in months, then rate must be expressed as a monthly rate.

**nPer**

Integer that specifies the total number of payment periods in the annuity. You must provide this value in the same units of measure as rate. For instance, if rate is expressed as a monthly rate, then nPer must be expressed in months.

**pmt**

Double numeric expression that specifies the amount of each payment. You must provide this value in the same units of measure as rate. For instance, if rate is expressed in months, then pmt must be expressed as a monthly payment.

**fvalue**

Double. Specifies the cash balance you want after you have made your final payment. For example:
- You set up a savings plan with a goal of having $75,000 in 18 years to pay for your child's education. For this plan, the future value is $75,000.
- You take out a loan for $11,000. The future value is $0.00, as it is for any typical loan.

**due**

Integer that specifies whether each payment is made at the beginning or at the end of each period. This value must be a 1 for beginning of period, or 0 (zero) for end of period.

**Returns**

Double

**Example**

The following example assumes you are considering the purchase of a corporate bond with a $1000 face value. The bond pays an annual coupon of $100, matures in 15 years, and the next coupon is paid at the end of one year. The yield to maturity on similar bonds is 12.5%. What is a fair price for this bond, or in other words, what is its present value? The answer, $834.18, is assigned to the variable PresentValue:
```
PresentValue = Finance.pv(.125, 15, 100, 1000, 0)
```

The following examples assumes you have won the lottery. The jackpot is $10 million, which you receive in yearly installments of $500,000 per year for 20 years, beginning one year from today. If the interest rate is 9.5% compounded annually, how much is the lottery worth today? The answer, $4,406,191.06, is assigned to PresentValue:
```
PresentValue = Finance.pv(.095, 20, 50000,10000000, 0)
```

The following example assumes you want to save $11,000 over the course of 3 years. If the APR is 10.5% and you plan to save $325 monthly, and if you make your payments at the beginning of each month, how much would you need to start off with in your account to achieve your goal? The answer, $2,048.06, is assigned to StartValue. Note that eachPmt is expressed as a negative number because it represents cash paid out:
```
StartValue = Finance.pv(.105/12, 3*12, -325, 11000, 1)
```

**See also**

Finance.fv function

Finance.ipmt function

Finance.nper function

Finance.pmt function

Finance.ppmt function

Finance.rate function

### Finance.rate

This function returns the interest rate per period for an annuity. An annuity is a series of cash payments, constant in value, made over a period of time. An annuity can be an investment, such as a monthly savings plan, or a loan, such as a home mortgage.

Rate calculates the interest rate on an annuity iteratively. Starting with the value of startingGuess, it repeats the calculation until the result is accurate to within 0.00001 percent. If it cannot determine a result after 20 iterations, the function fails.

The following rules apply:
- numberPayPeriods, and eachPmt must be expressed in terms of the same units, such as weekly, monthly, or yearly.
- You must express cash paid out, such as deposits to savings, using negative numbers and cash received, such as dividend checks, using positive numbers.

The following tips can be helpful:
- Because Rate uses the order of values within the array to interpret the order of payments and receipts, be sure to provide your payment and receipt values in the correct sequence.
- If Rate fails, try a different value startingGuess.

**Syntax**
```
double rate( integer nper, double pmt, double pvalue, double fvalue, integer due, double guess)
```

**Parameters**

**nper**

Integer that specifies the total number of payment periods in the annuity. You must provide this value in the same units of measure as pmt. For instance, if pmt is expressed as a monthly payment, then nper must be expressed in months.

**pmt**

Double numeric expression that specifies the amount of each payment. You must provide this value in the same units of measure as nper. For instance, if nper is expressed in months, then pmt must be expressed as a monthly payment.

**pvalue**

Double numeric expression that specifies the value today of a future payment, or of a stream of payments. For example, if you put $23.94 in the bank today and leave it there for 15 years at an interest rate of 10% compounded annually, you will end up with about $100. So in this case, the present value of that $100 is approximately $23.94.

**fvalue**

Double numeric expression that specifies the cash balance you want after you have made your final payment. For example:
- You set up a savings plan with a goal of having $75,000 in 18 years to pay for your child's education. For this plan, the future value is $75,000.
- You take out a loan for $11,000. The future value is $0.00, as it is for any typical loan.

**due**

Integer that specifies whether each payment is made at the beginning or at the end of each period. This value must be a 1 for beginning of period or 0 (zero) for end of period.

**guess**

Double numeric expression that specifies the value you estimate Rate will return. In most cases, this is 0.1, or 10 percent.

**Returns**

Double

**Example**

The following example assumes you have taken out a loan for $20,000, that you are paying off over the course of 3 years. If your payments are $653.26 per month, and you make them at the beginning of each month, what interest rate (APR) are you paying? The answer, .115 or 11.5%, is assigned to the variable InterestRate. Note that the return value of Rate must be multiplied by 12 to yield an annual rate:
```
InterestRate = Finance.rate(3*12, -653.26, 20000, 0, 1, .1) * 12
```

**See also**

Finance.fv function

Finance.ipmt function

Finance.nper function

Finance.pmt function

Finance.ppmt function

Finance.pv function

### Finance.sln

This function returns the straight-line depreciation of an asset for a single period. Straight-line depreciation is the oldest and simplest method of depreciating a fixed asset. It uses the book value of the asset less its estimated residual value, and allocates the difference equally to each period of the asset's life. Such procedures are used to arrive at a uniform annual depreciation expense that is charged against income before calculating income taxes. All arguments must be positive numbers.

**Syntax**
```
double sln( double cost, double salvage, double life )
```

**Parameters**

**cost**

Double numeric expression that specifies the initial cost of the asset.

**salvage**

Double numeric expression that specifies the value of the asset at the end of its useful life. You can type a salvage value to view the straight line depreciation offset by the salvage value, or return straight line depreciation without salvage value by supplying 0 (zero) in salvage value.

**life**

Double numeric expression that specifies the length of the useful life of the asset. You must provide this value in the same units of measure you want the function to return. For example, if you want SLN to determine the annual depreciation of the asset, assetLifespan must be given in years.

**Returns**

Double.

**Example**

The following example calculates the depreciation under the straight-line method for a new machine purchased at $1400, with a salvage value of $200, and a useful life estimated at 10 years. The result, $120 annually, is assigned to AnnualDeprec:
```
AnnualDeprec = Finance.sln(1400, 200, 10)
```

**See also**

Finance.ddb function

Finance.syd function

### Finance.syd

This function returns sum-of-years'-digits depreciation of an asset for a specified period. Sum-of-years'-digits is an accelerated method of depreciation that results in higher depreciation charges and greater tax savings in the earlier years of the useful life of a fixed asset than are given by the straight-line depreciation method (SLN), where charges are uniform throughout.

The function bases depreciation on an inverted scale of the total of digits for the years of useful life. For instance, if the asset's useful life is 4 years, the digits 4, 3, 2, and 1 are added together to produce 10. SYD for the first year then becomes four tenths of the depreciable cost of the asset, or the cost less salvage value. The rate for the second year becomes three tenths, and so forth.

The following rules apply:
- singlePeriod and assetLifespan must both be expressed in terms of the same units of time.
- All arguments must be positive numbers.

**Syntax**
```
double syd( double cost, double salvage, double life, integer period )
```

**Parameters**

**cost**

Double numeric expression that specifies the initial cost of the asset.

**salvage**

Double numeric expression that specifies the value of the asset at the end of its useful life.

**life**

Double numeric expression that specifies the length of the useful life of the asset. You must give this value in the same units of measure as period. For example, if period represents a month, then life must be expressed in months.

**period**

Integerthat specifies the period for which you want syd to calculate the depreciation. You must give this value in the same units of measure as life. For example, if life is expressed in months, then period must represent a period of one month.

**Returns**

Double

**Example**

The following example calculates the depreciation for the first year under the sum-of-years'-digits method for a new machine purchased at $1400, with a salvage value of $200, and a useful life estimated at 10 years. The result, $218.18, is assigned to Year1Deprec.
```
Year1Deprec = Finance.syd(1400, 200, 10, 1)
```

Note that:
- This result is equivalent to 10/55 * $1,200
- 55 = 10 + 9 + 8 + 7 + 6 + 5 + 4 + 3 + 2 + 1
- 10 is the 1st (Year 1) term in this series of digits:

The following example calculates the depreciation of the same asset for the second year of its useful life. The result, $196.36, is assigned to Year2Deprec.
```
Year2Deprec = Finance.syd(1400, 200, 10, 2)
```

Note that:
- This result is equivalent to 9/55 * $1,200
- 55 = 10 + 9 + 8 + 7 + 6 + 5 + 4 + 3 + 2 + 1
- 9 is the 2nd (Year 2) term in this series of digits:

**See also**

Finance.ddb function

Finance.sln function

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingReference.24.9.html

## Class Formatter

The Formatter class is a BIRT-provided JavaScript class that provides one static function to retrieve a formatted string from an object using any of the set String Format pattern values. These values are identical to the XML pattern markup for data type format values defined in Properties.

### Formatter.format

This function returns a formatted string derived from the input object

**Syntax**
```
string format(object value, string pattern)
```

**Parameters**

**value**

Object. The data to format into a patterned string.

**pattern**

String. The validvalues include:
- > for uppercase
- < for lowercase
- ^ to preserve leading white space
- Custom combinations of characters and the @ wildcard for the right-aligned character, such as @@@@@-@@@@ for zip+4.

**Returns**

String. The formatted string.

**Example**

The following example returns the uppercase values for the customer's last name:
```
Formatter.format(dataSetRow["CONTACTLASTNAME"], '>')
```

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJava.23.1.html

## Using Java to Write an Event Handler

Creating a Java event handler is more complex than creating a JavaScript event handler. You cannot type Java code directly in BIRT Report Designer.

To create a Java event handler class, compile the source for the Java class and make the class visible to BIRT. Creating a Java event handler for BIRT is simplified, however, by the fact that Eclipse is a robust Java development environment and supports integrating a Java project with a BIRT project.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJava.23.2.html

#### How to create an event handler class and add it to the Java project

This section describes the process for using the Eclipse Java development environment to create an event handler class for a scriptable BIRT element. The steps assume that the Java perspective is open and that a Java project exists in the workspace.
1. Add org.eclipse.birt.report.engine_.jar to a Java project, as described in the following steps:
  1. In Navigator, select a Java project and choose File>Properties. In Properties, select Java Build Path>Libraries. In Java Build Path, choose Add External JARs.
  2. In JAR Selection, navigate to the Eclipse /plugins directory. In a default Eclipse installation, this directory is in the following location:
```
<ECLIPSE_INSTALL>\eclipse\plugins
```

  3. Select org.eclipse.birt.core_.jar. Use control-click to select org.eclipse.birt.report.engine_.jar. Choose Open. Java Build Path appears. Choose OK.
2. Select the Java project and choose File>New>Class.
3. To set up the Java class properties, perform the following steps in New Java Class:
  1. Navigate to the folder where you want the Java source file to reside by choosing the Browse button beside Source Folder.
  2. If the new Java class is a part of a package, type the fully qualified package name in Package.
  3. In Name, type a name for the class.
  4. In Modifiers, select Public.
  5. Select the ROM element event adapter class to extend:
    - Choose the Browse button beside Superclass.
    - In Superclass Selection, in Choose a type, type the name of the event adapter class for the ROM element. For example, for a label element, type LabelEventAdapter.
    - Choose OK.
4. In New Java Class, select Generate comments. New Java Class appears similar to the one shown in Figure 23-3.
5. Choose Finish. The Java editor appears, similar to the one shown in Figure 23-4.
6. Add the event handler method for the event handler class. Import all required classes.
7. Choose File>Save.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJava.23.3.html

#### How to associate a Java class with a report element

The steps in this procedure make the following assumptions:
- A report design is open in the Report Design perspective.
- The report design includes a scriptable report item, such as a label.
- A Java class containing event handler methods for the scriptable report item is visible to BIRT.
1. In Outline, select the report element for which an event handler class is visible to BIRT.
2. In Property Editor, choose Event Handler.
3. Choose Browse. Class Selection shows available event handler classes.
4. Select the event handler class that extends the BIRT ROM event adapter class. Then, choose OK.

The fully qualified name of the event handler class appears in Property Editor.
5. Preview the report. The label's background color is red.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJavaScript.22.01.html

## Using JavaScript to Write an Event Handler

BIRT scripting is based on the Mozilla Rhino implementation of JavaScript, also called ECMAScript. Rhino implements ECMAScript version 1.5 as described in the ECMA standard ECMA-262 version 3. The complete specification for Rhino is located at:
```
http://www.ecma-international.org/publications/standards/Ecma-262.htm
```

#### How to use BIRT Report Designer to enter a JavaScript event handler

1. In Outline, select the report element, data source, or data set for which to write an event handler.
2. Choose the Script tab.
3. Select an event handler from the drop-down list of methods.
4. Type the event handler code in the script editor.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJavaScript.22.02.html

## Determining script execution sequence

You can determine the script execution sequence by writing code that generates a file containing a line for every script that you want to track.

To create an output file containing the script execution sequence, include initialization code in the ReportDesign.initialize script and finalization code in the ReportDesign.afterFactory script. In each script that you want to track, add code to write a line of text to the output file. It is easier to write the code in JavaScript than Java, but it is possible to write analogous code in Java.

The following sections show how to use JavaScript to determine script execution sequence.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJavaScript.22.03.html

### Providing the ReportDesign.initialize code

The following code in the ReportDesign.initialize method creates a file on your hard drive and adds one line to the file.
```
importPackage( Packages.java.io );
fos = new java.io.FileOutputStream( "c:\\logFile.txt" );
printWriter = new java.io.PrintWriter( fos );
printWriter.println( "ReportDesign.initialize" );
```

The preceding code performs the following tasks:
- Imports the Java package, java.io
- Creates a file output stream for the file you want to create
- Creates a PrintWriter object that every script can use to track script execution sequence

#### How to provide code for the ReportDesign.initialize script

1. Choose the Script tab.
2. In Outline, select the top line.
3. In Script, select initialize.
4. Type the code into the script editor.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJavaScript.22.04.html

### Providing code for the scripts you want to track

In every script that you want to track, type a single statement generating a line of output to your log file, as shown in the following statement:
```
printWriter.println( "Table.onRow" );
```

First, select the appropriate report element in Outline. Then, select the appropriate script from the script selection list. Use the same steps to type code into the script as shown in the preceding section.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJavaScript.22.05.html

### Providing the ReportDesign.afterFactory code

To close the log file, add the following statement to ReportDesign.afterFactory:
```
printWriter.close( );
```

Using this method flushes all the buffers and ensures that all script output appears in the file.

To provide the ReportDesign.afterFactory code, select the top line of the outline and select the afterFactory script on the script page.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJavaScript.22.06.html

## Tutorial 6: Writing an event handler in JavaScript

This tutorial provides instructions for writing a set of event handlers. The tutorial shows a basic report design that accesses the Classic Models, Inc. sample database. The design contains a table of customers with a column for the customer name. In this tutorial, you count customer names containing the string, Mini, then display the result in a pop-up window. These event handlers provide functionality equivalent to using an aggregate report item without the use of script.

In this tutorial, you perform the following tasks:
- Create the report design
- Create a counter in Table.onCreate
- Conditionally increment the counter
- Display the result

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJavaScript.22.07.html

### Task 1: Create the report design

Create a report design that uses the Classic Models, Inc. sample database to display a list of customer names.

The design appears in the layout editor.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJavaScript.22.08.html

### Task 2: Create a counter in Table.onCreate

To count the number of customers whose names contain the string Mini, first declare a global counter and set its value to zero. The Table.onCreate method is the most appropriate place to perform this task because Table.onCreate executes before retrieving any rows. In the next task, you conditionally increment this counter in the Row.onCreate( ) method.
1. In Layout, select the table by placing the cursor near the bottom left corner of the table. The table icon appears.
2. Choose the Script tab. The script editor appears.
3. Select onCreate from the list of available scripts.
4. Type the following line of code in the script editor for the onCreate method:
```
countOfMinis = 0;
```

5. To run the report and verify that the code did not create any errors, choose Preview.
6. Scroll to the bottom of the report, where JavaScript error messages appear. If there are no errors, the report appears.

If you see an error message, you may have typed the statement incorrectly. If so, go back to the script window, select the method you just modified, correct the error, and choose Preview again.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJavaScript.22.09.html

### Task 3: Conditionally increment the counter

To count the number of customers with the string Mini in their names, examine each customer's name and add one to the counter for every occurrence. A logical place to perform this task is in the Row.onCreate method, which executes for every retrieval of a row of data from the data source.
1. In Layout, select the Row. Then, choose Script.
2. From the list of available scripts at the top of the script window, select onCreate.
3. Type the following line of JavaScript code in the script window:
```
myrow=this.getRowData( );
```

Notice that when you enter the period after this, a pop-up containing all the available methods and properties, including getRowData appears. This line of code gets an instance of IRowData, which has a method, getExpressionValue( ), to get the contents of a column of the row.
4. Type the following line of JavaScript below the line you typed in step 3:
```
CustName=myrow.getExpressionValue( "row[CUSTOMERNAME]" );
```

This line of code returns the contents of the table column that comes from the CUSTOMERNAME column in the data set.
5. Type the following line of code to increment conditionally the counter you created in Task 2.
```
if( CustName.indexOf( "Mini" ) != -1 ) countOfMinis += 1;
```

You can use the JavaScript palette to insert each of the following elements in the preceding line:
  - indexOf( )

Select Native ( JavaScript ) Functions>String Functions>indexOf( )
  - !=

Select Operators>Comparison>!=
  - +=

Select Operators>Assignment>+=
6. Choose Preview to run the report again to verify that the code you entered did not create any errors.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJavaScript.22.10.html

### Task 4: Display the result

To display the count of customers with the string Mini in their names, insert code in a method that runs after the processing of all the rows in the list. One logical place for this code is in the ReportDesign.afterFactorymethod.
1. In Outline, select the report design.
2. Select the afterFactory method from the list of available scripts in the script editor.
3. Type the following code into the afterFactory method:
```
importPackage( Packages.javax.swing );
frame = new JFrame( "Count of Minis = " + countOfMinis );
frame.setBounds( 310, 220, 300, 20 );
frame.show( );
```

4. Select Preview to see the results. If there are no errors in the code, you see a report similar to the one in Figure 22-10.

If you do not see the Count of Minis window, look for it behind the Eclipse window. If the Count of Minis window does not appear, the most likely reason is a scripting error caused by an error in one of your code entries.

If you suspect that a scripting error occurred, scroll to the bottom of the report where all scripting error messages appear. In most situations, there is a brief error message next to a plus sign ( + ). The plus sign indicates that there is a more detailed error message that is only visible after you expand the brief error message. To expand the brief error message, choose the plus sign. Scroll down to see the more detailed error message.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ScriptingWithJavaScript.22.11.html

## Calling external JavaScript functions

In addition to executing JavaScript within a report, BIRT provides the option to use external JavaScript files located in the resource folder. Use the resources View and the property editor to associate these files with the selected report. For example, an external JavaScript file has the following content:
```
function getMyValue( ){
return "This is a test of the add js button";
}
```

If this file is located in the resource folder, a report developer can select the resources tab of the property editor and add the JavaScript file to the report. The JavaScript file is not imported, but is referenced in the report. After making this association, the developer can call getMyValue( ) in any BIRT expression or any of the event handler scripts.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/UsingScripting.21.1.html

## Using Scripting in a Report Design

BIRT provides a powerful scripting capability that enables a report developer to create custom code to control various aspects of report creation. This chapter provides an overview of scripting in BIRT. Subsequent chapters focus on implementing script event handlers in JavaScript and Java, writing event handlers for charts, and accessing data using scripted data sources.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/UsingScripting.21.2.html

## Overview of BIRT scripting

BIRT Report Designer supports writing custom event handlers in both Java and JavaScript. BIRT RCP Report Designer supports writing custom event handlers only in JavaScript.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/UsingScripting.21.3.html

### Choosing between JavaScript and Java

Both JavaScript and Java have advantages and disadvantages when writing an event handler. For a developer who is familiar with only one of the two languages, the advantage of using the familiar language is obvious, but for others the decision depends on the report requirements.

The advantages of using JavaScript to write an event handler include:
- Ease of adding a simple script for a particular event handler

Adding a JavaScript event handler to a report is less complicated than adding an event handler written in Java. To write a JavaScript event handler, there is no need to create a Java environment in Eclipse or to learn the Eclipse Java development process. There is no requirement to specify a package, implement an interface, or know the parameters of the event handler you write.

To add a JavaScript event handler, first select the name of the event handler from a drop-down list on the Script tab. Then, type the code.
- Simpler language constructs, looser typing, and less strict language rules

JavaScript is less demanding to code than Java due to its more relaxed requirements.

The advantages of using Java to write an event handler include:
- Availability of the Eclipse Java development environment

The Eclipse Java development environment is very powerful and includes such features as autocompletion, context sensitive help, keyboard shortcuts, and parameter hints.
- Ease of finding and viewing event handlers

All the Java event handlers for a report exist in readily viewable Java files. By contrast, the JavaScript event handlers are embedded in the design and you can view only one handler at a time.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/UsingScripting.21.4.html

### Using both JavaScript and Java

There is no requirement to write all event handlers in one language. You can write some in JavaScript and others in Java. If both a JavaScript and a Java event handler for the same event are available, BIRT uses the JavaScript handler.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ag-AggregatingData.html

## Aggregating Data

One of the key features of any report is the ability to display summary, or aggregate, information. For example, a sales report can show the overall sales total; sales subtotals by product type, region, or sales representatives; average sales figures; or the highest and lowest sales figures.

Aggregating data involves performing a calculation on a set of values rather than on a single value. For a simple listing report, aggregate calculations are performed on values in a specific field, over all the data rows in the report.

For example, BIRT calculates an average payment in a report by adding the values in the Amount field in every row, then dividing the total by the number of rows.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ag-HowToDisplayAggregateData.html

#### How to display aggregate data

1. In the palette, under Quick Tools, drag an aggregation element and drop it in the header or footer row of a group or a table.
2. In Aggregation Builder, specify the following information:
  1. In Column Binding Name, type a unique name. Remember, for each piece of calculated data to display in a report, there must be a column binding. The column binding name appears in the report design if you do not specify a value for the next option, Display Name.
  2. In Display Name, optionally type a name used only for display in the report design.
  3. In Data Type, select the type of the aggregate value.
  4. In Function, select an aggregate function.
  5. In Expression, do one of the following:
    - Select a data set field whose values to perform the aggregate calculation.
    - If performing an aggregate calculation on values other than values in a data set field, type an expression. You can open the expression builder to get help constructing an expression.
  6. In Filter Condition, specify the filter condition to use to determine which rows are factored in the aggregate calculation.
  7. In Aggregate On, select either table or a specific group:
    - Select table to perform the aggregate calculation over all the rows in the table.
    - Select a specific group to perform the aggregate calculation over all the rows in the selected group.

 In the example, the element returns the number of rows in the table, where the extended price of the product is greater than $5,000.00.
  8. Choose OK.

In the report design, the aggregation element displays the sigma symbol followed by the column binding name, as shown in the following example:
```
[Total_Products]
```

3. Preview the report to verify the results of the aggregation.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/bd-BindingData.html

## Binding Data

The data set or data sets that you create provide the data you want to use in a report. Before you can use or display this data in a report, you must first create the necessary data bindings. As the first tutorial demonstrated, to display the data in a report, you simply drag data set fields from Data Explorer to a table in the layout editor. Each time you insert a data set field, BIRT creates a data binding.

This data binding, called a column binding, defines an expression that specifies what data to display. The column binding also defines a name that report elements use to access data. To view the column bindings that BIRT creates for each data set field that you place in a table, select the table, then, in Property Editor, choose the Binding tab.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/bd-HowToCreateAColumnBinding.html

#### How to create a column binding

This procedure shows an example of creating a column binding for a data element.
1. Drag a data element from the palette and drop it in the report.
2. In New Data Binding, create a new column binding:
  1. In Column Binding Name, specify a unique name for the column binding.
  2. In Display Name, optionally specify a different name to display in the report design. If you leave this property blank, the report design displays the Column Binding Name value.
  3. In Data Type, select a data type appropriate for the data returned by the expression you specify next.
  4. In Expression, specify the expression that indicates the data to return, using one of the following methods:
    - Type the expression directly in the Expression field.
    - If you need help constructing the expression, choose the expression builder button to launch the expression builder.

Choose OK when you finish constructing the expression.
  5. Choose OK to save the column binding.

In the layout editor, the report design displays [Contact_Name] in the location where you inserted the data element, indicating that the data element uses the column binding you defined.
3. Preview the report. The data element displays the data defined in the column binding expression.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/cd-DisplayingDataInChartsIntro.html

## Displaying Data in Charts

You use the same kind of data sources for a chart as you do for other report items. You can open a connection to a data source and create the data set for a chart from the Data Explorer, or you can use an existing data set. You learned to create a data set in Task 4: "Build a data set" in Tutorial 1: "Building a simple listing report." The next section describes how to specify a data set used by another report item or a container.

How you retrieve and arrange data in a chart can be different from the way that you use data elsewhere in BIRT.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/cd-HowToChangeChartPreviewPreferences.html

#### How to change chart preview preferences

1. Choose Window>Preferences.
2. Expand Report Design. Select the Chart list item. Expand Chart and Field Assist.
3. To have the chart builder use randomly selected data in the chart preview window, deselect Enable Live Preview.
4. To set the number of rows that Data Preview displays, type a value in the field.
5. Choose OK.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/cd-HowToGroupCategoriesOnTheXaxis.html

#### How to group categories on the x-axis

1. In the chart builder, in Select Data, choose Edit Group and Sorting.
2. In Data Sorting, select Ascending or Descending.
3. In Sort On, type or select a value.
4. In Grouping, select Enabled to see the grouping options shown in Figure 14-1.
5. Use the following options to set up a group:
  - In Type, select Text, Numeric, or DateTime. If you select DateTime, you can specify the units to use to form the groups, such as Months.
  - In Interval, select a number that represents the size of the groups to create. For example, to group three-row sequences of text data, select 3. To group numeric data in sections of four, select 4.
  - In Aggregate Expression, select the function to use to aggregate the data in the group. You can select Average, Sum, Count, Distinct Count, First, Last, Minimum, and Maximum.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/cf-HowToFormatAnAxisTitle.html

#### How to format an axis title

In Axis Title, shown in Figure 15-8, you can position the title above or below an x-axis, or you can position the title to the left or right of a y-axis. You can outline the title, and add padding around it using Insets. You can change the size and style of the font, and add a shadow or a background color.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/cf-HowToModifyThePlotArea.html

#### How to modify the plot area

1. Navigate to Plot in the Chart Area section of Format Chart.

You see one of the two types of plot sections, depending on the type of chart.
2. To make an outline of an area visible, select Visible in Outline for one or both areas.
3. To make other modifications to the area, choose Area Format. Options that appear in Area Format vary. Formatting options depend on the type of chart that you select.
4. Modify any of the following options:
  - The outline style, width, or color
  - Padding to add space on any or all sides of the plot
  - Shadow, using the color picker to select a shadow color
  - Position of the plot
  - Space between the vertical edge of the plot and the vertical axis
  - Space between the horizontal edge of the plot and the horizontal axis
  - Padding around the plot area enclosed by the 2D axes
  - Constraints on the height or width of the plot block
5. When you are done, close Area Format, then choose Finish on the chart builder to save your changes.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/cf-HowToSetAChartBackgroundColor.html

#### How to set a chart's background color

1. In the chart builder, choose Format Chart, then navigate to the Chart Area section. Use the list on the left to navigate among sections.
2. Choose Background. The color palette opens.
3. Use the color palette to select a background color or image as follows:
  - To use one of the basic colors, select a color from the palette.
  - To use a transparent background, use the Opacity scroll tool to set the opacity to 0, then press Enter.
  - To use a gradient color, choose Gradient. In Gradient Editor, select a start color, end color, and rotation for the gradient pattern.
  - To use a custom color, choose Custom Color to show the custom color list, then select a color.
  - To use a background image, choose Image, then use Open to navigate to and select the image to use.

The background color or image appears in the chart builder.
4. To apply the color to the chart, choose Finish.

To define a custom color, on the color list, choose Define Custom Colors to show the custom color palette.

Use the options to select or define a custom color. When you finish, choose Add to Custom Colors, then choose OK.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/cf-HowToSetTheDataTypeAndFormatOfAnAxis.html

#### How to set the data type and format of an axis

1. In Format Chart, navigate to the axis section.
2. In Type, select a data type from the list.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/cf-LayingOutAndFormattingAChartIntro.html

## Laying Out and Formatting a Chart

Charts include many different visual elements, most of which are customizable. To clarify the presentation of data or to create a more pleasing composition, rearrange the chart layout. For example, change where the chart title appears or add padding between a series of bars and the axis on which they are arranged.

Before making changes to the layout of a chart, you must understand the parts making up a typical chart. Figure 15-1 identifies the elements of a basic bar chart, using different background colors to highlight the following areas:
- The plot containing all the parts of the chart
- The chart area containing the axes, their labels and titles, and the chart
- The legend containing information about the series displayed on the chart

The color and style of these chart elements can be changed. For example, modify a chart to:
- Use a company's standard color scheme
- Outline or add a background color to the labels, legend, or plot
- Change the color and shape of the series elements, such as the sectors in a pie chart or the candlesticks in a stock chart
- Add gridlines that extend across the plot
- Add data point labels to show the exact value of bars in a bar chart

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/cf-OverviewOfFormatting.html

## Overview of formatting

The following types of formatting changes are available for most charts:
- Laying out and formatting the chart area. Change the background color or outline of different chart areas or modify the padding between chart areas.
- Formatting numbers, dates, and times. Customize the appearance of dates and numbers in a chart, and add a prefix or suffix to numbers.
- Formatting the chart plot, title, and legend areas. Add color, an outline, and a shadow to highlight the plot, title, or legend.
- Formatting an axis. Adjust the line style of an axis, and modify the text style, position, coloring, or outline of axis labels or titles.
- Formatting a series. Change the type of a series, such as line or bar, the color or style of the series markers, and the attributes specific to each series type.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ch-ChartsTutorialIntro.html

## Tutorial 4: Creating a stand-alone chart

The tutorial provides step-by-step instructions to build a report that displays order totals organized by product line. The report presents information graphically in a pie chart. In this case, the chart is the entire report.

To create a chart, complete the following tasks:
- Set up the report design file and data. Create a new report, data source, and data set.
- Add the chart element to the report design. Insert a chart element into a report and select a chart type.
- Provide data for the chart. Link the chart to a data set and build the expressions that the chart uses.
- Change the chart title.
- Refine the chart appearance. Remove the chart legend and modify the labels that identify each sector.
- Preview the chart.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ch-TutT1QueryTheDataSource.html

### Task 1: Set up and query the data source

Before you start to design a chart, you must create a report design file for the chart, then set up the data source and data set that the chart uses. These tasks are discussed in detail in earlier sections of this book and in a tutorial in which you build a sample report. This tutorial builds on that knowledge. This task shows how to select the data to build a sample pie chart.
1. To create a new report, choose File>New>Report.
2. Name the new report design Chart.rptdesign. Choose Finish.
3. Build a data source using the sample database, Classic Models.
4. Build a data set for the chart. Use the following data set name:
```
ChartData
```

Use the following SQL SELECT statement:
```
SELECT Products.ProductLine,
sum(OrderDetails.QuantityOrdered)
FROM OrderDetails,
Products
WHERE Products.ProductCode=OrderDetails.ProductCode
GROUP BY Products.ProductLine
ORDER BY Products.ProductLine
```

This SELECT statement obtains values from the ProductLine column in the Products table, groups the results by product line, and calculates the sum of the order quantities for each group.
5. Choose Finish, then Preview Results to validate the query. By creating the SELECT statement correctly, you see the data shown in Figure 13-1.

The first column lists product line names. The second column shows the total orders for each product line. BIRT uses sequential numbers to name generated columns, such as the sum column named 2 in Figure 13-1.
6. To rename the sum column to be more descriptive, choose Output Columns. Select column 2, then choose Edit. In Edit Output Columns, use the following settings:
  1. In Alias, type:
```
TotalOrders
```

  2. In Display Name, type:
```
TOTALORDERS
```

  3. Choose OK.
7. To close Edit Data Set, choose OK.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ch-TutT2AddTheChartToTheReport.html

### Task 2: Add the chart to the report

In this task, use the palette to add a chart element, and select a chart type.
1. Choose Palette, then drag the chart element to the blank report design. The chart builder appears.

The lower part of the Select Chart Type page displays the different types of charts that you can create. Some chart types include several subtypes, giving you a wide range of available types. Choosing a chart type on Select Chart Type displays the available subtypes for that type of chart. By default, these subtypes create two-dimensional charts.
2. In the Select Chart Type list, select Pie. The chart builder shows a symbol of a pie chart in the Subtype area. Pie charts have only one subtype, so you see only one option in the Subtype area.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ch-TutT3ProvideDataForAChart.html

### Task 3: Provide data for a chart

In task 1, you created the data source connection and data set that you need. After selecting the data set to use, you must set up the expressions that the chart uses to represent the data graphically. Each type of chart uses data differently. For a pie chart, you must select data expressions that specify:
- The data values represented by sectors in the pie. In this tutorial, you use an expression that creates one sector for each product line value.
- The size of each sector. In this tutorial, the number of orders determines the size of each product-line sector.

You can use different techniques to provide a data expression in a chart. The easiest way to specify the data to use is to drag a column from Data Preview to a field. You can also type the expression or use expression builder to create an expression.
1. To navigate to the page you use to provide data, choose Select Data. The upper half of Select Data, shown in Figure 13-4, provides a chart preview.

Chart Preview displays a rough sketch of the chart for design purposes. The final published version looks more elaborate and complete, particularly if you choose to use live data for previews. In Chart Preview, the chart builder uses either live data from your data set or randomly generated sample data, depending on how you set the Enable Live Preview preference.
2. In the lower half of the Select Data page, select:
```
Use Data from
```

This report design includes only one data set. Select ChartData from the drop-down list. Select the Show data preview option if it is not selected. In the lower half of the chart builder, Data Preview displays some of the data from the data set.
3. In Data Preview, select the PRODUCTLINE column heading, and drag it to the empty Category Definition field.

A slice appears in the pie chart for each item in the category. The following expression appears in Category Definition:
```
row["PRODUCTLINE"]
```

4. To set the size of each sector, select the TotalOrders column header, and drag it to the empty field in Slice Size Definition.

The following expression appears in Slice Size Definition:
```
row["TOTALORDERS"]
```

In Data Preview, the TotalOrders column is colored to show that the chart uses the column. The image in Chart Preview changes to reflect the data you specified. The product lines are now the chart categories. The size of the sectors represents the total orders for each product line category.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ch-TutT4EnlargeChartAndPreview.html

### Task 4: Enlarge the chart and preview the report

You usually need to enlarge a chart after you finish designing it in the chart builder. The size of the default pie chart cannot accommodate all the Classic Model data, so you resize the chart in the layout editor. You need to look at a preview in the report editor to ensure that the size of the chart is appropriate.
1. To close the chart builder, choose Finish. The chart element appears in the layout editor.
2. Choose Preview to preview the report in the report editor. The chart appears small, relative to the report page. Also in this case, the chart element is too small to accommodate all the legend data. The preview truncates the some of the labels and you cannot see Vintage Cars at all.
3. To make the chart bigger so that all the data is visible and not so cramped, choose Layout, and enlarge the chart element to approximately 5 inches wide and 3 inches tall. To enlarge the chart, select it, then drag the handles that appear in the borders of the chart element.
4. Choose Preview to show the chart in the previewer again. The chart appears.

Compare the preview in Figure 13-11 with the preview in Figure 13-9.

Vintage Cars data is not visible.

The chart now uses the correct data, but the layout is not very attractive. You need to format the chart to make it visually appealing and to emphasize the points that you want. The remaining procedures in this tutorial help you to modify the chart. Some of the changes that you make include creating a new title, adjusting the data labels, and removing the legend.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ch-TutT5ChangeChartAndValueSeriesTitles.html

### Task 5: Change the chart and value series titles

Currently, the chart displays a default title. You provide new text for the title. The chart also displays a default title for the value series. Because there is only one value series in the chart, the number of orders, no title is necessary. You hide the series title.
1. Choose Layout to return to the layout editor, then double-click the chart element in the layout editor to open the chart builder.
2. Choose Format Chart. In the navigation list, choose Title. The title properties appear in the lower pane of the chart builder.
3. In Chart Title, type:
```
Orders by Product Line
```

4. Choose Value Series from the navigation list. The value series properties appear.
5. In the value series properties, select Show Series Labels. Then, choose Titles. Titles appears.
6. Deselect Visible. The chart preview no longer shows the value series title.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ch-TutT6RefineChartAppearance.html

### Task 6: Refine the chart appearance

The chart includes labels that identify the data value each sector presents. A legend identifies which product line each sector represents. Though the legend includes useful information, it also takes up space and reduces the size of the pie, so you may have to make a trade-off. One possibility is to remove the legend and use sector labels to display the product line information. Using the sector labels instead of a legend is a better choice when report users cannot easily distinguish colors. Each data label displays category information and value information. In this case, the category information is the sector name and the value information is the total number of orders for the sector.

In the following example, the label identifies the motorcycles sector:
```
Motorcycles: 12,778
```

1. To modify the legend, choose Legend from the navigation list at the left.
2. Deselect Visible.
3. Now you can add the legend information to the sector labels. Navigate to the Value Series formatting section, then choose Labels. Series Labels appears.
4. To add the section name to the label, ensure that Category Data appears in the drop-down list in the Values area, then choose Add. Category Data appears below Value Data in the list.

You need to rearrange the label data, so the Category Data, which are the product line names, appear before the values in the chart labels. For example, you want the label to read Classic Cars, 35,582 instead of 35,582, Classic Cars.
5. Select Value Data, and choose Remove.
6. In the drop-down list, select Value Data, and choose Add.

Now the labels display information in the correct order, but you still need to change the label appearance. When you use more than one kind of information in a label, you can use a separator between the different sections. The default separator is a comma.
7. To change the separator, in Separator, type a colon (:) then a space.

To change the number format of the value part of the label, select Value Data in Values, then choose the Format Editor. In Edit Format, you can change the format of date-and-time or numerical data.
8. Select Standard, then change the value in Fraction Digits to 0.

Choose OK to close Edit Format.
9. To change the formatting attributes of the label text, choose Font Editor.

Edit Font appears.
  1. In Font, select Tahoma. Then, in Size, type 11.
  2. Choose OK, and close Series Labels.
10. Now set a consistent length for the leader lines that connect the labels to the sectors. Figure 13-23 indicates where to find the leader line settings.
  1. In Leader Line Style, accept the default, Fixed Length. Change Leader Line Length to 20.
  2. To separate the pie sectors so that a set amount appears between them, in Slice, set By Distance to 3.

To make the chart more useful to the report users, you can add interactive features, such as hyperlinks and highlighting. You can add interactive features to the chart area, legend, marker lines, and to other parts of the chart.

You have finished creating and formatting the chart.
11. To close the chart builder and see the chart element in the layout editor, choose Finish. Then, choose Preview to preview the chart.

The chart appears. The completed chart shows the category names for each sector as well as the sector values. The size and organization of the chart make quick analysis possible, while still providing detailed data. For example, the user can immediately see that the largest pie sector is Classic Cars, which has 35,582 orders, followed by Vintage Cars, which has 22,933. The two car sectors are larger than all other sectors combined. Other product-line groups, such as Trains, do not contribute significant numbers of orders.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ch-UsingAChartIntro.html

## Using a Chart

A chart is a graphical representation of data or the relationships among sets of data. A chart displays complex data in an easy-to-assimilate format. Use the BIRT Report Designer chart builder to create a chart for a report. The chart builder facilitates selecting a chart type and sub-type, organizing the data into visual elements, and formatting the elements. Visual elements can include bars in a bar chart, points and trend lines in a line chart, and dials in a meter chart to name a few.

To create an effective chart, begin by deciding what data to display and then select the chart type that best presents that data. For example, to show the growth of a company's business units over time, use a chart that tracks data along an axis, such as a line chart or a bar chart. To show scientific X-Y data, use a scatter chart.

This section discusses the types and sub-types of charts available in the BIRT Report Designer, provides a tutorial in which you use the BIRT sample database, Classic Models, and includes a tour of the design interface. As you complete the tutorial, you learn the essential chart-building tasks.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/con-AboutBIRTDataSources.html

## About BIRT data sources

To access data for a BIRT report, you create and use a BIRT data source. A BIRT data source is an object that contains the information to connect to an underlying data source. Each type of data source requires different connection information. Use Data Explorer, shown in Figure 2-1, to create and manage BIRT data sources.

You can create as many data sources as is necessary for a report. The data sources can be of different types. For example, a report can use data from a database and data from a flat file repository.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/con-ConnectingToADataSource.html

## Accessing Data

Enterprise report data is frequently stored in a variety of systems and formats. BIRT Report Designer provides wizards to set up access to the following types of data sources:
- Excel data sources
- Flat file data sources
- Hive data sources
- JDBC database connection for Query Builder data sources
- JDBC data sources
- MongoDB data sources
- POJO data sources
- Scripted data sources
- Web services data sources
- XML data sources

A report, however, is not limited to using data from these data sources. Developers can write JavaScript or Java scripts to get data from Java objects, such as Enterprise JavaBeans. Developers can also use BIRT's Open Data Access (ODA) framework to write custom data drivers to access data from any source, including data stored in proprietary systems.

After creating a BIRT data source, you specify what data to retrieve. Data sources, especially databases, typically contain more data fields than are needed for a report. Retrieving excess data fields slows report generation. This section also discusses how to create data sets to retrieve data from the different data source types.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/con-HowToAddAJDBCDriver.html

#### How to add a JDBC driver

This procedure assumes you are creating a new JDBC data source, and you need to install a new driver because the driver that the database requires is not available in the list of drivers.
1. In New JDBC Data Source Profile, shown in Figure 2-16, choose Manage Drivers.
2. In Manage JDBC Drivers, choose Add to install the JAR file that contains the driver.
3. Navigate to the directory that contains the JAR file. Select the JAR file and choose Open. Manage JDBC Drivers shows the new JAR file.
4. Choose Drivers to see the list of installed drivers.
5. Optionally, set the properties for a driver, using the following steps:
  1. Select the new driver, then choose Edit.
  2. In Edit JDBC Driver, specify the following information:
    - In Driver Display Name, type a user-friendly name that describes the driver. This name appears in parenthesis next to the driver class name in Driver Class on New JDBC Data Source Profile.
    - In URL Template, type the URL format that the driver requires. This URL format appears in Driver URL on New JDBC Data Source Profile.

  3. Choose OK. Manage JDBC Driver displays the new display name and URL template syntax suggestion.
6. In New JDBC Data Source Profile, specify the connection properties to connect to the JDBC data source. The Driver Class list displays the installed driver.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/con-HowToDeleteJDBCDriversInAJARFile.html

#### How to delete JDBC drivers in a JAR file

1. Right-click an existing JDBC data source, then choose Edit from the context menu. Edit Data Source appears.
2. Choose Manage Drivers to open the JDBC driver manager.
3. Select the JAR file that contains the driver, then choose Delete.

BIRT Report Designer removes the JAR file and any drivers that it contains from the JDBC drivers directory.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/con-HowToSpecifyConnectionInformationForDatabaseOrOtherJDBCDataSource.html

#### How to specify the connection information for a database or other JDBC data source

1. In Data Explorer, right-click Data Sources, then choose New Data Source.
2. In New Data Source, specify the following information:
  1. Select JDBC Data Source from the list of data source types.
  2. In Data Source Name, type a name for the data source. The name must be unique in the current report.
  3. Choose Next.

New JDBC Data Source Profile appears.
3. Specify the connection information for the JDBC data source.
  1. In Driver Class, choose a driver class from the drop-down list. If you do not see the driver class that you need, add the driver as described later in this section.
  2. In Database URL, type the URL for the database, using the format that the driver requires. For a MySQL database, for example, the format is:
```
jdbc:mysql://<host>:<port>/<database>
```

  3. In User Name, type a valid user name to connect to the JDBC data source. This field can be left blank if the data source does not require a user name.
  4. In Password, type a valid password to connect to the JDBC data source. This field can be left blank if the data source does not require a password.
  5. In JNDI URL, type the full path to the connection pooling service, if applicable. The following path is an example:
```
java:comp/env/jdbc/MyDataSource
```

In the example, MyDataSource is the name of the JNDI database service.
4. To ensure that the connection information is correct, choose Test Connection. If Test Connection returns an error, repeat the preceding steps to correct the error. Then, test the connection again.
5. Choose Finish. The new JDBC data source appears under Data Sources in Data Explorer.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/con-HowToSpecifyConnectionInformationForExcelDataSource.html

#### How to create an Excel data source

1. In Data Explorer, right-click Data Sources, then choose New Data Source.
2. In New Data Source, specify the following information:
  1. Select Excel Data Source from the list of data source types.
  2. In Data Source Name, type a name for the data source.
  3. Choose Next.
3. In New Excel Data Source Profile, specify the workbook to use as the data source.
  1. Use the drop-down menu for Browse to select either Relative path or Absolute path.
  2. In Select file, specify the Excel file to use as the data source.
  3. Select additional options, as necessary:
    - Use first line as column name indicator.
    - Use second line as data type indicator.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/con-HowToSpecifyConnectionInformationForHiveDataSource.html

#### How to create a Hive data source

1. In Data Explorer, right-click Data Sources, then choose New Data Source.
2. In New Data Source, specify the following information:
  1. Select Hive Data Source from the list of data source types.
  2. In Data Source Name, type a name for the data source.
  3. Choose Next.
3. In New Hive Data Source Profile, specify the properties to connect to the Hive system.
  1. In Database URL, type the URL to the Hive system.
  2. In User Name and Password, type the user credentials to connect to the system.
  3. In Add File Statement, optionally type one or more Add File statements to add script files to the Hadoop distributed cache, as shown in the following example. Separate each Add File statement with a semicolon.
```
add file /usr/local/hive/rating_mapper.py; add file /usr/local/hive/weekday_mapper.py;
```

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/con-HowToSpecifyConnectionInformationForMongoDBDataSource.html

#### How to create a MongoDB data source

BIRT uses MongoDB Java driver 5.13.0, with the bson, mongodb-driver-core, and mongodb-driver-sync bundles replacing mongo-java-driver. Socket keep-alive is always enabled by the driver; the legacy socketKeepAlive property no longer changes this setting.
1. In Data Explorer, right-click Data Sources, then choose New Data Source.
2. In New Data Source, specify the following information:
  1. Select MongoDB Data Source from the list of data source types.
  2. In Data Source Name, type a name for the data source.
  3. Choose Next.
3. In New MongoDB Data Source Profile, specify the properties to connect to your MongoDB database instance. Choose Mongo Database URI Elements to specify the elements of the URI individually, or choose Mongo Database URI to type the URI string.
  - If you choose Mongo Database URI Elements, provide values for the following properties:
    - Server Host: The IP address of the database server to which to connect.
    - Server Port: The port on which the database server listens for requests. The default value is 27017.
    - Database Name: The name of the database from which to retrieve data.
    - User Name and Password: User authentication is required only when the MongoDB process is run in a secure mode. Username and password are optional when MongoDB is run without authentication in a trusted environment.
  - If you choose Mongo Database URI, type the URI string in the following format:
```
mongodb://[username:password@]host1[:port1][,host2[:port2],...[,hostN[:portN]]][/[database][?options]]
```

4. Optionally, enable one or both of the following properties:
  - Keep Socket Alive: When enabled, a MongoDB connection is kept alive through firewalls.
  - Consistent Request Session: When enabled, all database operations within an ODA connection use the same MongoDB connection, ensuring that they occur in a fixed order with predictable results.

5. Choose Test Connection. If the connection is successful, choose Finish. If the connection is unsuccessful, you must provide different values for the connection properties.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/con-HowToSpecifyConnectionInformationForPOJODataSource.html

#### How to create a POJO data source

1. In Data Explorer, right-click Data Sources, then choose New Data Source.
2. In New Data Source, specify the following information:
  1. Select POJO Data Source from the list of data source types.
  2. In Data Source Name, type a name for the data source. Choose Next.
3. In New POJO Data Source Profile, shown in Figure 2-26, specify the properties to connect to the POJO.
  1. In Runtime Properties, specify the location of the POJO classes that define the run time properties of the data source. Click the arrow icon next to Add Jars, then select either Relative path or Absolute path.
    - Select Relative path to specify a path that is relative to the folder designated as the resource folder. By default, BIRT uses the current project folder as the resource folder.

In Select Jars/Zips, which displays the contents of the resource folder, select the JAR file, then choose OK.
    - Select Absolute path to specify the full path in the file system. Browse the file system and select the JAR file, then choose OK.
  2. In Design Time Properties, specify the location of the POJO classes that define the design time properties of the data source. The data set editor uses this information to list the get methods, which you select to define the column mappings for the POJO data set. Use the instructions in the previous step to specify either a relative path or absolute path to the POJO classes.
4. Choose Test Connection to ensure that the connection information is correct. If Test Connection returns an error, repeat the preceding steps to correct the error.
5. Choose Finish. The new POJO data source appears under Data Sources in Data Explorer.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ct-CrosstabTutorialIntro.html

## Tutorial 5: Creating a cross tab

This tutorial provides instructions for creating a cross tab that displays sales totals by state and product line. The cross tab uses data from the Customers, OrderDetails, and Products tables in the sample database, Classic Models.

In this tutorial, you perform the following tasks:
- Create a new report
- Build a data source
- Build a data set
- Set up data for the cross tab
- Add a cross tab to the report
- Add grand totals

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ct-HowToFilterDataAtTheCrossTabLevel.html

#### How to filter data at the cross tab level

1. Select the cross tab.
2. In Property Editor, choose Filters and choose Add.
3. In New Filter Condition, specify the following information:
  1. In Target, choose one of the following options:
    - Choose Group level to filter data in a specific dimension, then select a group. For example, if the cross tab displays sales totals by product line and by year, you can create a filter to display data for certain product lines or for certain years.
    - Choose Measure to filter measure data, then select a measure. For example, you can create a filter to display sales totals greater than a specific number.
    - Choose Detail to filter on a field that is not used in the cross tab, but that is defined in the cube.

In Filter Condition, the first field displays the expression of the selected group or measure. You can change this value.
  2. Complete the filter condition by specifying the following information:
    1. In the first field, select a dimension or a measure, or a group total for which to evaluate values. Alternatively, choose the expression builder button to create an expression.
    2. In the second field, select the operator that specifies the type of filter test.
    3. In the third field, specify the value to search in the dimension or measure specified in the first field. You can type a value, or choose  to display a list of values. You can also specify an expression that evaluates to a value.

 The filter limits the data to include only states not equal to CA.
  3. Choose OK to save the filter.
4. Preview the report.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ct-PresentingDataInACrossTabIntro.html

## Presenting Data in a Cross Tab

A cross tab displays data in a row-and-column matrix that looks similar to a spreadsheet. Like a spreadsheet, the cross tab is ideal for summarizing data in a compact and concise format. It displays summary, or aggregate, values such as sums, counts, or averages. The cross tab groups these values by one set of data listed down the left side of the matrix and another set of data listed across the top of the matrix.

 The cross tab uses data from three fields: state, productline, and extendedprice.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ct-TutT1CreateANewReport.html

### Task 1: Create a new report

1. Choose File>New>Report.
2. In New Report, select a project in which to save your report.
3. Type the following text as the file name:
```
SalesByStateAndProductLine.rptdesign
```

4. Choose Finish. A blank report layout appears in the layout editor.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ct-TutT2BuildADataSource.html

### Task 2: Build a data source

Before you begin designing your report in the layout editor, create a data source to connect your report to the Classic Models database.
1. Choose Data Explorer.
2. Right-click Data Sources, and choose New Data Source.
3. Select Classic Models Inc. Sample Database from the list of data sources, use the default data source name, then choose Next. Connection information about the new data source appears.
4. Choose Finish. BIRT Report Designer creates a new data source that connects to the sample database.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ct-TutT3BuildADataSet.html

### Task 3: Build a data set

In this procedure, you build a data set to indicate what data to extract from the Customers, OrderDetails, and Products tables.
1. In Data Explorer, right-click Data Sets, and choose New Data Set.
2. In New Data Set, type the following text for data set name:
```
Sales
```

3. Choose Next.
4. Use the following SQL SELECT statement to indicate what data to retrieve. Type the column and table names, or drag them from Available Items to the appropriate location in the SELECT statement.
```
SELECT Customers.state,
Orderdetails.quantityOrdered,
Orderdetails.priceEach,
Products.productline
FROM Customers INNER JOIN Orders ON Customers.customerNumber = Orders.customerNumber
INNER JOIN Orderdetails ON Orders.orderNumber = Orderdetails.orderNumber
INNER JOIN Products ON Orderdetails.productCode = Products.productCode
WHERE Customers.country = 'USA'
```

This SELECT statement joins four tables to get the required data.
5. Choose Finish to save the data set. Edit Data Set displays the columns specified in the query, and provides options for editing the data set.
6. Choose Computed Columns, then choose New to create a computed field that calculates extended prices by multiplying values from the QUANTITYORDERED and PRICEEACH fields.
7. In New Computed Column, specify the following values:
  1. In Column Name, type
```
EXTENDED_PRICE
```

  2. In Data Type, select Float.
  3. In Expression, type
```
row["QUANTITYORDERED"] * row["PRICEEACH"]
```

Alternatively, open the expression builder to construct the expression by selecting the appropriate data set fields. Note that data set field names are case-sensitive. If you typed row["quantityOrdered"] in the Expression field, BIRT displays an error when you preview the results returned by the data set. The case requirement for data set field names is unlike the SELECT statement where you can type table field names in any case.
  4. Choose OK to save the computed field.
8. Choose Preview Results to confirm that the query returns the correct data.
9. Choose OK to save the data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ct-TutT4SetUpDataForTheCrossTab.html

### Task 4: Set up data for the cross tab

In this procedure, you set up the following items:
- A data group, or dimension, containing values to use as the cross tab's row headings
- A data group, or dimension, containing values to use as the cross tab's column headings
- A summary field, or measure, providing aggregate values to use in the cells of the cross tab

Data that you set up for a cross tab is stored in an entity called a cube.
1. In Data Explorer, right-click Data Cubes, and choose New Data Cube.
2. In Data Cube Builder, specify the following information:
  - In Name, type
```
Sales Cube
```

  - In Primary dataset, select Sales.
3. Choose Groups and Summaries.
4. In Available Fields, expand Sales. Drag STATE and drop it on the following location:
```
(Drop a field here to create a group)
```

5. In Add Group, use the default group name. Choose OK.
6. Drag PRODUCTLINE from Available Fields and drop it on the following location:
```
(Drop a field here to create a group)
```

7. Use the default group name.

Cross Tab Cube Builder shows the STATE and PRODUCTLINE dimensions you created.
8. Drag EXTENDED_PRICE from Available Fields and drop it on the following location:
```
(Drop a field here to create a summary field)
```

EXTENDED_PRICE(SUM) appears under Summary Field. SUM indicates that the SUM aggregate function is used to calculate the totals of the EXTENDED_PRICE values. The cube builder selects the SUM function by default. You can, however, select a different function to apply to a measure by selecting the measure, then choosing Edit.

9. Choose OK to save the cube. The Sales cube appears under Data Cubes in Data Explorer.
10. Expand the Sales Cube to view its contents.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ct-TutT5AddACrossTabToTheReport.html

### Task 5: Add a cross tab to the report

In this procedure, you add a cross tab to the report, then you insert data from the cube into the cross tab.
1. Choose the palette, then drag a cross-tab element from the palette to the report. A cross tab appears in the report.
2. Choose Data Explorer. Under the first group in the Sales cube, drag STATE and drop it in the cross-tab area that displays the following text:
```
Drop data field(s) to define rows here
```

3. From the Sales cube, under Group1, drag PRODUCTLINE and drop it in the cross-tab area that displays the following text:
```
Drop data field(s) to define columns here
```

4. From the Sales cube, under Summary Field, drag EXTENDED_PRICE and drop it in the cross-tab area that displays the following text:
```
Drop data field(s) to be summarized here
```

5. Using the property editor, select Hide Measure Header for the crosstab.

The cross tab should look like the one shown in Figure 16-9.
6. Choose Preview.

The row headings display the states, the column headings display product lines, and the cells display the sales totals. The first cell displays 458563.64, which is the sales total of classic cars sold in California.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ct-TutT6AddGrandTotals.html

### Task 6: Add grand totals

Each number displayed in the cross tab represents the sales total of a particular product for a particular state. In this procedure, you add grand totals to display the total sales of all products for each state, the total sales of each product, and the total of all sales across products and states.
1. Choose Layout to resume editing the cross tab.
2. Select the cross tab, if necessary, by clicking on the tab in the lower left corner of the cross tab. Make sure you select the entire cross tab, not just a part of it.
3. In Property Editor, choose the Row Area tab.
4. Choose Grand Totals, then choose Add.
5. In Grand Total, shown in Figure 16-11, use the default values, then choose OK.

A new row is added to the bottom of the cross tab. In this row is a label that displays Grand Total and a data element that displays [EXTENDED_PRICE].
6. In Property Editor, choose the Column Area tab.
7. Choose Grand Totals, then choose Add.
8. In Grand Total, use the default values, then choose OK. A new column is added to the cross tab.
9. Preview the report. Grand totals appear in the last row and last column of the cross tab.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ds-AboutDataSets.html

## About data sets

A data set is an object that defines all the data that is available to a report. To create a data set, you must have an existing BIRT data source. As with data sources, BIRT Report Designer provides wizards to create data sets. The first and the only required step in creating a data set is to select the data to retrieve from a data source. After this first step, you can optionally process the raw data as needed for the report. For example, you can change the names of columns, create computed columns, and define filters to provide a subset of the data to the report.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ds-HowToAddAComputedFieldToADataSet.html

#### How to add a computed field to a data set

1. In Edit Data Set, choose Computed Columns.
2. Choose New to create a new computed field.
3. In New Computed Column:
  1. In Column Name, type a name for the computed field.
  2. In Data Type, select a data type appropriate for the data returned by the computed field.
  3. To perform a calculation on all the rows in the data set, in Aggregation, select an aggregate function. If performing an aggregate calculation, you can optionally specify a filter expression in Filter to determine which rows to include in the calculation.
  4. In Expression, specify the expression to calculate the desired value. You can either type the expression or use the expression builder to construct the expression. To use the expression builder, complete the following steps:
    - Choose the expression builder button to open the expression builder. In Category, select Available Data sets, then select your data set. Double-click an item to add it to the text area at the top.
    - Choose OK to save the expression. The expression appears in the Expression field in New Computed Column.
  5. Choose OK to save the computed field. Computed Columns displays the computed field and the expression you defined.
4. Choose Output Columns to see all the columns that are specified in the data set. The computed field appears on this page.
5. Choose Preview Results to confirm that the computed field returns the correct data.
6. Choose OK to save your changes to the data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ds-HowToChangeTheNumberOfRowsThatAppearInPreviewResults.html

#### How to change the number of rows that appear in Preview Results

1. Choose Window>Preferences.
2. In Preferences, click the plus sign (+) beside Report Design to expand the item.
3. Choose Data Set Editor.
4. In Number of rows to display, type the maximum number of rows to display, then choose OK.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ds-HowToCreateASQLQueryToRetrieveDataFromJDBCDataSource.html

#### How to create a SQL query to retrieve data from a JDBC data source

This procedure assumes you have already created the JDBC data source that this data set uses.
1. In Data Explorer, right-click Data Sets, then choose New Data Set.
2. In New Data Set, specify the following information:
  1. In Data Source Selection, under JDBC Data Source, select the data source to use.
  2. In Data Set Type, select SQL Select Query.
  3. In Data Set Name, type a name for the data set.
  4. Choose Next.

Query displays the information to help you create a SQL query. Available Items lists the items in the data source.
3. To see the tables in a database, expand the database.

You can use the following filter options to display specific schemas or objects. Choose Apply Filter after specifying the filters.
  - In Schema, select an item to display only objects from that schema.
  - In Type, select the type of objects - tables, views, or stored procedures - to display.
  - In Filter, type one or more letters to display only the objects that have names beginning with those letter or letters. You can also use SQL filter characters for the database that you are using. For example, on some databases, an underscore (_) matches any single character, and the percent sign (%) matches any sequence of characters.
4. To display the columns in a table or view, click the plus sign (+) next to a table or view name.
5. In the text area, type a SQL statement that indicates what data to retrieve from the JDBC data source. Alternatively, drag tables, views, and columns from Available Items to the text area to insert their names in the SQL statement at the insertion point.

For some databases, if a table or column name contains spaces or SQL reserved words, you must enclose the name in quotation marks (" "). If you drag and drop tables and columns, and those items need to be enclosed in double quotation marks, select the Use identifier quoting option. When this option is selected, the data set editor inserts the quotation marks around a table or column name when you drop it in the text area.
6. Choose Finish. Edit Data Set displays the columns specified in the query, and provides options for editing the data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ds-HowToCreatePOJODataSet.html

#### How to create a POJO data set

This procedure assumes you have already created the POJO data source that this data set uses.
1. In Data Explorer, right-click Data Sets, then choose New Data Set.
2. In New Data Set, specify the following information:
  1. In Data Source Selection, select the POJO data source to use. Data Set Type displays POJO Data Set.
  2. In Data Set Name, type a name for the data set.
  3. Choose Next.
3. In New POJO Data Set, specify the following information:
  1. In POJO Data Set Class Name, specify the POJO class that retrieves the data at run time. Choose Browse to find and select the class.
  2. In Application Context Key, use the default key or delete it. This property is optional.

4. Choose Next.
5. Map methods or fields in a POJO class to data set columns, using the following steps:
  1. In POJO Class Name, specify the POJO class that contains the get methods to map to columns. You can choose Browse to find and select the class.

The data set editor uses a get* filter to display all the get methods in the specified POJO class.
  2. Double-click the get method to map to a data set column.

Add Column Mapping displays the mapping information.

Choose OK to accept the default values.
  3. Repeat the previous step for every column to add to the data set.
6. Choose Finish to save the data set. Edit Data Set displays the columns, and provides options for editing the data set.
7. Choose Preview Results to view the data rows returned by the data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ds-HowToJoinDataSets.html

#### How to join data sets

1. In Data Explorer, right-click Data Sets, and choose New Joint Data Set.
2. Select the first data set for the joint data set from the drop-down list at the left of New Joint Data Set. The columns of the first data set appear in the panel below your selection.
3. Select the second data set for the joint data set from the drop-down list at the right of New Joint Data Set. The columns of the second data set appear.
4. Select the columns to join. Select one column from the first data set, and one column from the second data set.

Typically, you select the columns that are common to both data sets. BIRT Report Designer does not prevent you from selecting two unrelated columns. Doing so, however, typically does not provide the correct results.
5. Select a join type, then choose Finish.
6. In Edit Data Set, choose Preview Results to see the rows returned by the joint data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ds-HowToSpecifyWhatDataToRetrieveDataFromExcelDataSource.html

#### How to specify what data to retrieve from an Excel workbook

1. In Data Explorer, right-click Data Sets, then choose New Data Set.
2. In New Data Set, specify the following information:
  1. In Data Source Selection, select the Excel workbook. Data Set Type displays Excel Data Set.
  2. In Data Set Name, type a name for the data set.
  3. Choose Next.
3. In New Excel Data Set, specify the data to retrieve:
  1. In Select worksheet, select the worksheet from which to retrieve data.
  2. In the left pane, select the columns to include in the report design, then choose the right arrow. The columns appear in the right pane.
  3. To rearrange the columns, select a column in the right pane, and choose the up or down arrow to move the column in the list.
  4. To select columns from another worksheet, repeat substeps 1-3.
4. Choose Finish to save the data set. Edit Data Set displays the columns, and provides options for editing the data set.
5. Choose Preview Results to view the data rows returned by the data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ds-HowToSpecifyWhatDataToRetrieveDataFromHadoopDataSource.html

#### How to specify what data to retrieve from a Hadoop system

1. In Data Explorer, right-click Data Sets, then choose New Data Set.
2. In New Data Set, specify the following information:
  1. In Data Source Selection, select the Hive data source to use. Data Set Type displays HQL Select Query.
  2. In Data Set Name, type a name for the data set.
  3. Choose Next.
3. In HQL Query, in Query Text, type a HQL statement that indicates what data to retrieve.
4. Choose Finish to save the data set. Edit Data Set displays the columns, and provides options for editing the data set.
5. Choose Preview Results to view the data rows returned by the data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ds-HowToSpecifyWhatDataToRetrieveDataFromMongoDBDataSource.html

#### How to specify what data to retrieve from a MongoDB database

1. In Data Explorer, right-click Data Sets, then choose New Data Set.
2. In New Data Set, specify the following information:
  1. In Data Source Selection, select the MongoDB data source to use. Data Set Type displays MongoDB Data Set.
  2. In Data Set Name, type a name for the data set.
  3. Choose Next.
3. In New MongoDB Data Set, in Query, do the following:
  1. In MongoDB Collection, select the collection from which to retrieve data. Not required if you enter a Run Database Command expression.
  2. In Command Operation, in Command type, optionally select a command type. Choose Expression and type an expression in Command Expression Builder. The default command type is FindQuery.
  3. In Number of Documents to search for fields, type the number of documents for which to search for fields, then choose Find Fields. The fewer the number of documents to scan, the faster the response.

Available Fields displays the fields defined in the scanned documents. The letter D preceding a field name indicates that the field is a subordinate document. Square brackets ([]) following a field name indicate that the field is an array. If you do not see the fields you expect and want, increase the number of documents to scan, then choose Find Fields.
  4. In Available Fields, select the field or fields whose data to retrieve. To move a single field from Available Fields to Selected Fields, select the field and choose >. You can select a field at any level, for example a subordinate document field, not just a leaf field (lowest level). To move all fields in a node from Available Fields to Selected Fields, select the node and choose >>.

4. Choose Finish to save the data set. Edit Data Set displays the output columns, and provides options for editing the data set.
5. Choose Preview Results to view the data rows returned by the data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ds-HowToUseAStoredProcedureToRetrieveDataFromJDBCDataSource.html

#### How to use a stored procedure to retrieve data from a JDBC data source

This procedure assumes you have already created the JDBC data source that this data set uses.
1. In Data Explorer, right-click Data Sets, then choose New Data Set.
2. In New Data Set, specify the following information:
  1. In Data Source Selection, select the JDBC data source to use.
  2. In Data Set Type, select SQL Stored Procedure Query.
  3. In Data Set Name, type a name for the data set. Choose Next.

Query displays a template for executing a stored procedure.
3. In Available Items, navigate to the stored procedure. Select the stored procedure, and drag it to the text area. The stored procedure name appears at the insertion point. Type the arguments if the stored procedure uses parameters.

 The stored procedure has three parameters. The text area displays the call statement to run the stored procedure.
4. Choose Finish to save the data set.
5. Verify the results returned by the stored procedure, using one of the following steps:
  - If the stored procedure returns a result set, choose Preview Results to see the data rows. If a stored procedure returns multiple result sets, select the result set you want by specifying the result set's name or number. To do so, choose Settings and, in Result Set Selection, specify the result set.
  - If the stored procedure returns output parameter values, choose Preview Output Parameters.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ds-HowToViewAndChangeOutputColumns.html

#### How to view and change output columns

1. Choose Output Columns from the left pane of Edit Data Set. Output Columns displays the names and types of the columns.
2. To edit the properties of an output column, select the column name, then choose Edit. Edit Output Column displays the properties you can set.
3. Choose OK to save the edits.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/ex-WritingExpressions.html

## Writing Expressions

You can create many reports using data that comes directly from a data source simply by dragging the data set fields from Data Explorer to the report. Sometimes, however, you want to display information that is not in the data source, or you want to display data differently from the way it appears in the data source. You might also want to sort data using a formula, rather than sorting on an existing field. For these cases, and many others, write expressions using JavaScript.

An expression is a statement that produces a value. An expression can be a literal value, such as:
```
3.14
"It is easy to create reports with BIRT"
```

When you drag a field into the report, BIRT Report Designer creates a column binding with the correct expression. The expression specifies the name of the field from which the report displays values. For example, the following expressions get values from the customerName field and the phone field, respectively:
```
dataSetRow["customerName"]
dataSetRow["phone"]
```

An expression can contain any combination of literal values, fields, operators, variables, and functions that evaluates to a single value. In the following examples, the first expression combines static text with a field, the second uses a JavaScript function, and the third multiplies the values of two fields:
```
"Order Total: " + row["orderTotal"]
row["orderDate"].getYear()
row["itemQuantity"] * row["itemPrice"]
```

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fl-FilteringData.html

## Filtering Data

Data sources typically contain large amounts of data. Reports usually need only a specific subset of data that meets certain conditions. You can select specific records to use in a report by using filters. For example, rather than get information about all customers, you can create filters to select customers in a certain region or customers with a certain credit rank. You can also design filters that provide the report user with the opportunity to specify the filter conditions when the report runs. This section discusses creating filters for which you specify the conditions at design time.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fl-HowToFilterAtTheDataSetLevel.html

#### How to filter at the data set level

1. In Data Explorer, right-click the data set from which to filter rows, then choose Edit. Edit Data Set displays the query for the data set.
2. Choose Filters from the left side of the window. Edit Data Set displays filter information.
3. Choose New to create a filter condition.
4. In New Filter Condition, specify the following values:
  - In the first field, select a field from the drop-down list. Alternatively, open the expression builder to create a more complex expression.
  - In the second field, select an operator from the drop-down list.
  - In the third field, specify the value to search. Type the value, select from the list of values, or use the expression builder to create a more complex value expression. If you select the Is True, Is False, Is Null, or Is Not Null operator, a value is not required.
  - In the fourth field, which appears only if you select the Between or Not Between operator, specify a value.

Choose OK to save the new filter condition.
5. To create additional filter conditions for the data set, repeat steps 3 and 4.
6. Choose Preview Results to verify the results that filtering the data set returns. If you specified multiple filter conditions, the data set returns only rows that match all filter conditions. To return rows that match any one of the filter conditions, create a single filter condition that contains an OR expression, then select the Is True operator.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fl-HowToFilterAtTheGroupLevel.html

#### How to filter at the group level

These instructions assume that you have already created a table that displays data from a data set, and created a group or groups to organize the data.
1. In the layout editor, select the table that contains the data to filter.
2. In Property Editor, choose the Groups tab. Property Editor displays the groups that you defined for the table.
3. Double-click the group for which you want to filter data. Edit Group displays the properties of the group.
4. Under Filters and Sorting, choose the Filters tab.
5. Choose Add to create a filter condition.
6. In New Filter Condition, specify the filter condition, then choose OK.
7. Choose OK.
8. Preview the report to verify the results. The report displays a different set of group values.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fl-HowToFilterAtTheReportElementLevel.html

#### How to filter at the report element level

These instructions assume you already created a report that uses an element to display data from a data set.
1. In the layout editor, select the table, cross tab, chart, or list from which to filter data. Property Editor displays the properties of the selected element.
2. In Property Editor, choose the Filters tab. Property Editor displays the Filters page.
3. Choose Add to create a filter condition.
4. In New Filter Condition, specify the filter condition, then choose OK. For detailed steps, see the previous section.
5.
6. Preview the report to verify the results. If you specified multiple filter conditions, the report displays only rows that match all filter conditions.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fl-HowToFilterRheRowsToRetrieveFromAJDBCDataSource.html

#### How to filter the rows to retrieve from a JDBC data source

This procedure assumes that you have already created a JDBC data set using a SQL query or stored procedure.
1. In Data Explorer, double-click the data set to which to add a filter condition.
2. In Edit Data Set, add a WHERE clause to the SELECT statement to specify a filter condition.
3. Choose Preview Results to verify that the query returns only the rows that meet the filter condition.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-FormattingReportContent.html

## Formatting Report Content

Formatting is what you do to make a report visually appealing and effective. Format a report, for example, to highlight certain data, change the display of dates, numbers, or currency values, adjust the spacing between report elements, or display data based on a specified condition or output format.

BIRT Report Designer provides many options for customizing the appearance of report elements. Using various formatting properties, you can change the alignment, color, font, size, and other properties of these report elements. You can also add background colors, draw borders around elements, and so on.

Familiarity with CSS is useful because BIRT follows the CSS specification as closely as possible. Many of the formatting properties available in BIRT Report Designer are the same as CSS formatting properties.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToApplyAStyle.html

#### How to apply a style

1. Right-click the report element to which you want to apply a style.
2. Choose Style>Apply Style from the context menu, then choose one of the styles in the list. The list displays all the styles you created and imported. Choose None to remove the style currently applied to the report element. The report element's appearance changes according to the style you choose.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToCreateAFormattingRule.html

#### How to create a formatting rule

1. In the layout editor, select the report element to format conditionally.
2. Choose the Highlights tab in Property Editor. The Highlights page appears. It is empty if you have not yet specified any formatting rules for the selected element.
3. Choose Add to add a new formatting rule.
4. In New Highlight, create the rule for applying a particular format to the report element by completing the following steps:
  1. Think of the rule in plain English first. For example:
```
If the order total is greater than $50,000.00, then set
the font color to blue and the font style to bold.
```

There are two parts to the rule: If (condition) and Then (format). The New Highlight dialog helps you specify the condition and format parts of the rule by breaking them down to more specific parts.
  2. Specify the condition part of the rule by completing the following steps:
    1. In the first field, specify the first part of the conditional expression. Using the example rule, this part is order total:
      - If the order total values come directly from the selected element, from the drop-down list, choose Value of this data item.
      - If the order total values come from another data element, choose that element's column binding name from the drop-down list.
    2. In the second field, specify the second part of the conditional expression by selecting an option from the list. Using our example rule, this part is Greater than.
    3. In the third field, specify the third part of the conditional expression. Using our example rule, this part is a value of 50000.

You have now completed the condition part of the rule, which specifies the following:
```
If row["OrderTotal"] is greater than 50000
```

  3. Specify the format part of the rule, which is "then set the font color to blue and the font style to bold," by completing the following steps:
    - Choose Color, then select a color from the color picker.
    - Choose B to select the Bold format.
    - Alternatively, if you created a style named order_data_highlight, for example, that specifies the formats, you can select the style from the list of styles next to Apply Style.
  4. Choose OK to save the highlight rule.

The rule that you created appears in Highlight List. The rule takes effect the next time you run the report.
5. Preview the report to test your formatting rule.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToCreateAStyle.html

#### How to create a style

1. In the layout editor, select the report element to which you want to apply a style. To create a style but not apply it to any elements, click in an empty area on the report page.
2. Choose Element>Style>New Style. New Style appears. The left side displays the property categories. The right side displays the properties for the category that you select.
3. Specify one of the following settings:
  - To apply style properties to a specific type of report element, select Predefined Style, and select a style from the drop-down list.
  - To create a user-named style, select Custom Style, and specify a unique descriptive name. Ensure that the name is not the same as any of the predefined style names. If you specify a name that is the same as a predefined style, your custom style takes precedence, and you can no longer use the predefined style to apply cascading styles.
4. Set the desired style properties by selecting a property category on the left and specifying property values.
5. When you finish setting style properties, choose OK to save the style. If you selected an element before you created the style, BIRT Report Designer applies the style to that element.

The custom styles and predefined styles that you define appear in Outline. Any time you want to change a style, access it from this view.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToDeleteAFormattingRule.html

#### How to delete a formatting rule

1. In the layout editor, select the report element whose formatting rule you want to delete.
2. In Property Editor, choose Highlights. The Highlights page displays the formatting rule or rules for the element.
3. Select the rule you want to delete, then choose Remove.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToDeleteAStyle.html

#### How to delete a style

1. Choose Outline to view all the styles that you created and imported.
2. Under Styles, right-click the style you want to delete, then choose Delete. If the style is not in use, it is deleted. If the style is in use, BIRT Report Designer prompts you to confirm the deletion.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToHideAnElementConditionally.html

#### How to hide an element conditionally

1. Select the element to hide conditionally.
2. In Property Editor, under Properties, choose Visibility. The Hide Element option appears.
3. Select Hide Element to specify that this element be hidden. If you want the element, such as an empty row, to always be hidden, this selection is all you need to do. To hide the element conditionally, specify the condition as well.
4. Select the report format to which to apply the hide condition.
  - To apply the hide condition for all report formats, select For all outputs.
  - To apply the hide condition for certain report formats, select For specific outputs. Also select this option to apply different conditions, depending on the report format.
5. Specify the hide condition by performing the following tasks:
  1. Open the expression builder.
  2. In the expression builder, create an expression that specifies the hide condition. Remember, think about when to hide the element, not when to display it. For example, to display the text message, Jumbo, when a loan amount exceeds $363,000.00, conditionally hide the text element using the following expression:
```
row["LoanAmount"] < 363000
```

This expression hides the text message when loan amounts are less than $363,000.00.
  3. Choose OK.
6. Preview your report to test the conditional visibility.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToImportStyles.html

#### How to import styles

1. Select the layout editor.
2. Choose Element>Style>Import CSS Style.
3. In Import CSS Styles, in File Name, specify the name of the CSS file from which to import styles. Choose Browse to find the file. Import CSS Styles displays all the styles defined in the CSS file.css.
4. Select the styles that you want to import. To import all the styles, choose Select All.
5. When you finish making your selections, choose Finish. BIRT Report Designer copies the styles to the report. The imported styles appear in the Styles list in Outline.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToLinkACSSFile.html

#### How to link a CSS file

1. In Resource Explorer, right-click Shared Resources, then choose Add Resource.
2. In Add Resource, specify the CSS file to place in the resource folder.
  1. In Source File, type the path to the CSS file, or choose Browse to locate and select the file.
  2. In File Name, optionally type a new name for the CSS file.
  3. In Folder, the read-only path value shows the location of the BIRT resource folder. Add the CSS file to this root folder, or choose Browse to select a subfolder in which to place the CSS file.

  4. Choose Finish. The CSS file appears in Resource Explorer, and it is available to any report design. Expand the file to display all styles.
3. Link the CSS file to the report by performing the following tasks:
  1. Choose Outline.
  2. Right-click Styles, then choose Use CSS File.
  3. In Use CSS, choose Browse to select the CSS file to link to the report. The Browse dialog, shown in Figure 6-8, displays the resource folder and the CSS files in the folder.
  4. Select the CSS file, then choose OK. Use CSS displays the selected CSS file and the styles in that file.
  5. Optionally, link a CSS file at report view time, using the following steps. Use this option to apply HTML-only selectors, such as :link and :visited to customize the style of hyperlinks.
    1. Choose Include CSS file at view time.
    2. In URI, type the location of the CSS file. Type a full or relative URL.
  6. Choose OK. The linked CSS file and its styles appear under Styles in Outline. The style names appear in gray, indicating that they are not defined in the report design, but rather, are linked from an external file.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToMapDataValuesToDifferentDisplayValues.html

#### How to map data values to different display values

1. Select the data element for which to replace values.
2. In Property Editor, choose the Map tab.
3. In Map List, choose Add to create a map rule.
4. In New Map Rule, specify the following information:
  1. In the first field, specify the expression that refers to the data set field for which you want to replace values. You can select, from the drop-down list, Value of this data item. The following is an example of an expression:
```
row["creditrank"]
```

  2. In the second field, select an operator from the list. For example:
```
Equal to
```

  3. In the third field, specify the value to replace. For example:
```
"A"
```

You must enclose string values in quotation marks (" ").
  4. Specify the value that you want to display, using one of the following options:
    - Under "Then display following value:", type the text to display. For example:
```
Excellent
```

    - Specify a resource key. Choose Browse to select a resource key. You can access resource keys only if you have assigned a resource file to the report.

  5. Choose OK. The rule that you created appears in Map List. When you select the rule, the display value appears in the box at the right.
  6. Repeat steps 3 through 5 to create additional rules, one for each data value to replace.
5. Preview the report to check the results of the map rules.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToMergeTableOrGridCells.html

#### How to merge table or grid cells

1. Select the cells to merge by using Shift-click. A border appears around the selected cells.
2. Right-click within the border, then choose Merge Cells from the context menu. The cells merge into one.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToModifyAFormattingRule.html

#### How to modify a formatting rule

1. In the layout editor, select the element whose formatting rule you want to modify.
2. In Property Editor, choose Highlights. The Highlights page displays the formatting rule or rules for the element.
3. Double-click the rule you want to modify. Edit Highlight displays the elements that make up the rule.
4. Make the desired changes, then choose OK.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToModifyAStyle.html

#### How to modify a style

1. In Outline, expand Styles.
2. Right-click the style you want to modify, then choose Edit Style.
3. In Edit Style, modify the desired style properties, then choose OK. All report elements that use that style are automatically updated to reflect the new format.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToResizeAColumnOrRowByDraggingItsBoundary.html

#### How to resize a column or row by dragging its boundary

1. Select the tab at the bottom left corner of the grid or table. Guide cells appear at the top and left sides of the grid or table.
2. In the guide cell area, select a row or column boundary, and drag it until the row or column is the desired size.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToSpecifyAColumnWidth.html

#### How to specify a column width

1. Select the tab on the bottom left corner of the grid or table. Guide cells appear at the top and left sides of the grid or table.
2. Select the guide cell of the column to resize.
3. In Property Editor, under Properties, choose General.
4. Specify a value for Width. You can specify different units of measurements, including inches, centimeters, millimeters, and a percentage of the total grid or table width.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-HowToSpecifyARowHeight.html

#### How to specify a row height

1. Select the tab at the bottom left corner of the grid or table. Guide cells appear at the top and left sides of the grid or table.
2. Select the guide cell of the row to resize.
3. In Property Editor, under Properties, choose General. Property Editor displays the general properties of the row.
4. Specify a value for Height. You can specify different units of measurements, including inches, centimeters, millimeters, and points.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/fm-ResizingMarginsBordersAndPaddingOfElements.html

### Resizing margins, borders, and padding of elements

As in CSS, BIRT Report Designer provides three properties to define the horizontal and vertical space between elements:
- Border is a visible or invisible line around the element.
- Padding is the space between the content of an element and the border.
- Margin is the space between the border and other elements.

You can use the padding and margin properties of an element to adjust the horizontal and vertical spacing of content in a report.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/gs-AboutTheReportDesignEnvironment.html

## About the report design environment

BIRT Report Designer provides a flexible environment that meets the needs of both beginning report developers and experienced report developers who want the power of programming. It provides the following features:
- Report templates that include instructions to help new report developers get started quickly
- Customizable views that enable report developers to tailor the environment to their style of working
- User-friendly tools for designing, debugging, and previewing reports
- Sample reports that demonstrate how to use various product features
- Accessibility features, such as access to all report design functionality from the keyboard instead of the mouse

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/gs-IncreaseTheSpaceBetweenRows.html

### Task 7: Format the report

Now that you verified that the report displays the correct data in the correct order, you can turn your attention to improving the report's appearance. You perform the following tasks in this section:
- Edit the text of the column headings.
- Format the column headings.
- Display the contact first and last names on the same line.
- Increase the space between rows.

#### Edit the column headings

1. Choose Layout to return to the layout editor.
2. Double-click the first column heading, CUSTOMERNAME. The column heading is in the first row - the header row - of the table.
3. To replace all the highlighted text, start typing, then press Enter when you finish. To edit the text, click once to deselect the text, then position the cursor where you want to add or delete characters.

Replace CUSTOMERNAME with the following text:
```
Customer
```

4. Repeat steps 2 and 3 to change the second and third column headings to the following text:
```
Phone
Contact
```

The report design should look like the one shown in Figure 1-23.

#### Format the column headings

To format a report element, set its properties in one of the following two ways:
- Set an element's properties through Property Editor. Use this method to format only the selected element.
- Define a style that contains the desired properties, and apply the style to an element. Use this method to define format properties once and apply them to more than one element.

You might notice that in the report design, the column headings appear in plain text and are center-aligned. The generated HTML report, however, displays the column headings in bold and centered. This discrepancy occurs because BIRT uses the browser's default format for items placed in a table header.

In this procedure, you use the Property Editor to align the column headings to the left, and you define a style to add color to the header row.
1. To format the column headings using Property Editor:
  1. Select all the column headings. To select multiple elements, press and hold the Shift key as you click each element. Property Editor displays the properties for the selected elements.
  2. Choose the Left button to align the column headings to the left.
  3. Choose the B button to format the column headings as bold text.
  4. Deselect the column headings by clicking the white space outside the table.
2. To add a background color to the header row, using a style:
  1. From the main menu bar, choose Element>Style>New Style.

New Style appears. The left side displays the property categories. The right side displays the properties for the category that you select.
  2. For Custom Style, type the following name for the style:
```
table_header_row
```

  3. Choose Background from the list of property categories. New Style displays the background properties that you can set.
  4. Specify a color for the Background Color property, using one of the following methods:
    - Select the button next to the property, then select a color from the color palette that appears.
    - Select a color from the drop-down list.

Choose OK.
  5. In the layout editor, select the table. Selecting the table causes guide cells to appear at the top and left side of the table.
  6. Select the guide cell next to the header row.
  7. In Property Editor, choose Properties, then choose General to display the general properties for the row.
  8. Apply the style that you just created by selecting table_header_row from the drop-down list next to Style. BIRT Report Designer applies the style to the header row and it appears in color.
3. Preview the report. The report should look like the one shown in Figure 1-27.

#### Display first and last names on the same line

When you place multiple elements in a single cell, BIRT Report Designer creates block-level elements. If you are familiar with HTML, you know that each block element starts on a new line. To display multiple elements on the same line, you need to set them as inline elements. Alternatively, you can concatenate the first and last name values to display in a single data element, as described in this procedure.
1. Choose Layout to return to the layout editor.
2. Delete the data element that displays [CONTACTLASTNAME].
3. Double-click the data element that displays [CONTACTFIRSTNAME].

Edit Data Binding, shown in Figure 1-28, shows information about the data associated with the current data element. In Expression, dataSetRow["CONTACTFIRSTNAME"] indicates that the data element displays data from the CONTACTFIRSTNAME field in the data set.
4. Click the expression builder button next to the Expression field.

The expression builder displays the expression in the text area at the top of the window.
5. To concatenate the first and last names, edit the expression as follows:
```
dataSetRow["CONTACTFIRSTNAME"] + " " + dataSetRow["CONTACTLASTNAME"]
```

 The empty quotation marks (" ") add a space between the first name and last name. You can type the expression in the text area or double-click an item in the lower right of the window to insert it in the expression.
6. Choose OK to close the expression builder.

The edited expression appears in Edit Data Binding.
7. Choose OK to save the changes to the data element.
8. Preview the report. The report should look like the one shown in Figure 1-30.

#### Increase the space between rows

The default layout adds a minimum space between table rows. Typically, you will want to adjust the spacing between rows.
1. Choose Layout to return to the layout editor.
2. Select the table's detail row, the middle row.

Property Editor displays the properties for the row. The title that appears in Property Editor shows the type of element that you select, so you should see Property Editor - Row.
3. In the General properties, set Height to 24 points. The height of the row increases.
4. Preview the report. The report should look like the one shown in Figure 1-33. There is more space between the rows of data.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/gs-LearningTheBasics.html

## Learning the Basics

This section provides an overview of the report design process and environment. The section also includes step-by-step procedures for building your first report.

Designing a report involves the following tasks. You do not have to perform all the tasks in the order in which they are presented here, but if you are new to BIRT Report Designer or learning how to design reports, you can use the following task list as a starting point:
- Plan the report.
- Start a new report design.
- Specify the data to use.
- Lay out the report.
- Format the report.
- Design a master page.
- Preview and test the report.

For those who do not have report development expertise, it is important to understand that the process of creating a report is iterative rather than linear. You typically perform each task multiple times and in different orders. You might specify the data to use, lay out data, preview the report, then modify the data set, change the layout, preview the report again, and so on, until you are satisfied with the report's contents and appearance.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/gs-Tut1BuildingASimpleListingReportIntro.html

## Tutorial 1: Building a simple listing report

This section provides step-by-step instructions for building a report that lists customer names, phone numbers, and contact names. The report uses data from the sample database that is supplied with BIRT Report Designer, Classic Models.

In this tutorial, you perform the following tasks:
- Create a new project. If you are using BIRT RCP Report Designer, you do not complete this step.
- Create a new report.
- Build a data source.
- Build a data set.
- Lay out the report to display each row of the data set.
- Sort the data.
- Format the report to enhance its appearance.
- Create a report title.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/gs-TutT1CreateANewProject.html

### Task 1: Create a new project

Eclipse organizes files by projects. You can create one project to organize all your reports or create multiple projects to organize your reports by categories. For each project that you create, Eclipse creates a directory in your file system.

If you are using BIRT RCP Report Designer, this task does not apply to you.
1. Choose File>New>Project. New Project, which appears in Figure 1-2, displays the types of projects that you can create.
2. If necessary, expand Business Intelligence and Reporting Tools, select Report Project, then choose Next.
3. In New Report Project, in Project name, type the following text:
```
My Reports
```

4. To add the project, choose Finish. You can now see the project in the Navigator view.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/gs-TutT2CreateANewReport.html

### Task 2: Create a new report

You can create a report in the following ways:
- Start with a blank report design.
- Use a predefined report template.

For each template, BIRT Report Designer provides a cheat sheet, which contains step-by-step instructions, to help you create the report.

For this tutorial, you start with a blank report design.
1. Choose File>New>Report. New Report appears. New Report is slightly different in BIRT RCP Report Designer.
2. In BIRT Report Designer, in the tree view of the available folders, select the project that you created. This step applies only to BIRT Report Designer users.
3. Type the following text as the file name:
```
Customers.rptdesign
```

4. Choose Next. New Report provides options for starting with a blank report and several report templates.
5. Select Blank Report, then choose Finish. Your new report appears in the main window. This window displays the layout editor. The layout editor shows an empty report page.

The remainder of this tutorial provides the detailed steps for creating the customer report.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/gs-TutT3BuildADataSource.html

### Task 3: Build a data source

Before you begin designing your report in the layout editor, you build a BIRT data source to connect your report to a database or other type of data source. When you build a data source, you specify the driver class, data source name, and other connection information that is specific to the type of data source. For this tutorial, you use the sample database, Classic Models, that is already configured for use with BIRT Report Designer. You do not need to specify the connection information for this sample database.
1. Choose Data Explorer. If you use the default report design perspective, Data Explorer is to the left of the layout editor, next to Palette. If Data Explorer is not open, choose Window>Show View>Data Explorer.
2. Right-click Data Sources, then choose New Data Source from the context menu. New Data Source displays the types of data sources you can create.
3. Select Classic Models Inc. Sample Database from the list of data source types. Use the default data source name, then choose Next. Connection information about the new data source appears.
4. Choose Finish. BIRT Report Designer creates a new data source that connects to the sample database. It appears within Data Sources in Data Explorer, shown in Figure 1-10.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/gs-TutT4BuildADataSet.html

### Task 4: Build a data set

Now, you are ready to build your data set. A data set identifies the data to retrieve from the data source. If your report connects to a JDBC data source, such as the sample database, you use a SQL SELECT statement to specify the data to retrieve.
1. In Data Explorer, right-click Data Sets, and choose New Data Set from the context menu.
2. In New Data Set, in Data Set Name, type the following text:
```
Customers
```

3. Use the default values for the other fields.
  - Data Source Selection shows the type and name of the data source that you created earlier.
  - Data Set Type indicates that the data set uses a SQL SELECT query.
4. Choose Next.

The Query page displays information to help you create a SQL query. Available Items lists all the schemas in the data source, including CLASSICMODELS, which you use for this tutorial and other reports you want to create with the sample database. You can click the plus (+) sign next to CLASSICMODELS to display the tables. The text area on the right side of this dialog shows the following required keywords of a SQL SELECT statement:
```
select
from
```

5. In the text area, type the following SQL SELECT statement to specify the data to retrieve:
```
select customerName,
contactLastName,
contactFirstName,
phone
from Customers
```

Although the data set editor shows table and column names in uppercase letters, you can type these names in the case you prefer because SQL is not case-sensitive. If you do not want to type the query, you can drag columns and tables from Available Items to the text area.

The SELECT statement that you created, which is shown in Figure 1-12, gets values from the CUSTOMERNAME, CONTACTLASTNAME, CONTACTFIRSTNAME, and PHONE columns in the CUSTOMERS table.
6. Choose Finish to save the data set. If you typed the query correctly, Edit Data Set appears. If you made a mistake, an error message appears before Edit Data Set opens. Edit Data Set displays the columns you specified in the query, and provides options for editing the data set.
7. Choose Preview Results to make sure the query is valid and that it returns the correct data.
8. Choose OK.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/gs-TutT5LayOutTheReport.html

### Task 5: Lay out the report

In this procedure, you insert elements in the report page to display the data from the data set that you created previously. You start by inserting a table element, then you insert data elements in the table. It is important to understand the functionality that the table provides. The table:
- Iterates through all the data rows that a data set returns
- Enables you to lay out data easily in a row and column format
1. Choose Palette. The palette displays all the elements that you can place in a report.
2. Drag a table element from the palette, and drop it in the report in the layout editor. Insert Table prompts you to specify the number of columns and detail rows to create for the table. The dialog also prompts you to select a data set to bind with the table.
3. In Insert Table, specify the following values:
  - In Number of columns, type 3.
  - In Number of details, type 1.
  - In Data Set, select Customers from the drop-down list.

Choose OK. A table appears in the layout editor.
4. Choose Data Explorer.
5. In Data Explorer, expand Data Sets, then expand Customers. The columns that you specified in the query appear below Customers.
6. Drag CUSTOMERNAME from Data Explorer, and drop it in the first cell in the table's detail row. The detail row displays the main data in the report. In the generated report, the detail row repeats to display all the data rows from the data set.

In the layout editor, the table cell in which you dropped the CUSTOMERNAME field contains a data element that displays [CUSTOMERNAME]. Above this data element is a label element that the layout editor automatically added to the header row. This label displays the field name as static text. It serves as the column heading.
7. Drag PHONE from Data Explorer, and drop it in the second cell in the detail row.
8. Drag CONTACTFIRSTNAME, and drop it in the third cell in the detail row.
9. Drag CONTACTLASTNAME, and drop it in the third cell in the detail row, below CONTACTFIRSTNAME. The report page should look like the one shown in Figure 1-16.
10. Choose Preview, the tab at the bottom of the layout editor. BIRT Report Designer generates and displays the report in HTML format. Scroll down to see the entire report.

As Figure 1-17 shows, the data is correct, but it appears in random order. It makes more sense to sort the data alphabetically by customer name. The report's appearance also needs improvement.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/gs-TutT6SortTheData.html

### Task 6: Sort the data

When you first create and preview a report, the report displays the data rows in the order in which the query returns them. The order can vary, depending on many factors, such as how data was supplied in the data source. In most cases, you will want to change the order in which data appears in the report.
1. Choose Layout to return to the layout editor.
2. Open Property Editor, if necessary. If you use the default report design perspective, Property Editor appears below the layout editor. If it is not open, choose Window>Show View>Property Editor.
3. In the layout editor, select the table by selecting the Table tab in the lower left corner. This tab appears when you hover the mouse pointer over the lower left corner of the table.

Property Editor displays the properties for the table.
4. Choose the Sorting tab, then choose Add to specify a sort key.
5. In New Sort Key, specify the following values:
  - In Key, select CUSTOMERNAME from the drop-down list.
  - Use the default values for the other fields.

Choose OK. The Sort page displays the defined sort key.
6. Preview the report. The sorted data appears in ascending order by customer name.

Notice that names with uppercase letters appear at the top of the list. BIRT sorts string data by UCS-2 code point values. In ASCII-based character sets, uppercase letters have lower code point values than lowercase letters. Therefore, uppercase letters appear before lowercase letters.
7. Sort the customer names case-insensitively so that ANG Resellers appears after American Souvenirs Inc., rather than before.
  1. Choose Layout to return to the layout editor.
  2. In the Sort page, shown in Figure 1-22, select the sort key, then choose Edit.
  3. In Edit Sort Key, change the Sort Key expression to the following expression, then choose OK:
```
row["CUSTOMERNAME"].toUpperCase()
```

This expression uses the JavaScript toUpperCase( ) function to convert all the customer name values to uppercase before sorting. JavaScript function names are case-sensitive, so you must type toUpperCase( ) exactly as shown. References to column names are also case-sensitive. In this expression, row["CUSTOMERNAME"] is the correct name to use. If you type row["customername"], for example, BIRT Report Designer displays an error when you run the report. You can verify the capitalization of a column name by looking at the name that is displayed in Data Explorer.
8. Preview the report.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/gs-TutT8CreateAReportTitle.html

### Task 8: Create a report title

All your report needs now is a title. To display a title, you can use either a label element, a text element, or a data element. The following list describes each type of element:
- The label element is suitable for short, static text, such as column headings.
- The data element is suitable for displaying dynamic values from a data set field or a computed field.
- The text element is suitable for multiline text that contains different formatting or dynamic values.

In this procedure, you use a text element and HTML tags to format the text. Note that you are not required to use HTML to create formatted text. If, however, you are well-versed in HTML or web design, you might prefer using HTML to create a block of formatted text.
1. Choose Layout to return to the layout editor.
2. Choose Palette.
3. Drag the text element from the palette, and drop it above the table.
4. In Edit Text Item, select HTML from the drop-down list that displays Auto.

When you select HTML, you can embed HTML tags or CSS properties in the text. You can type the tags or you can insert the commonly used HTML tags that the text editor provides.
5. Specify the following text in the text area, shown in Figure 1-34:
```
<CENTER><B><span style="font-size: larger">
Customer List
</B></span><BR>
<FONT size="small">For internal use only</FONT><BR><BR>
Report generated on <VALUE-OF>new Date( )</VALUE-OF>
</CENTER><BR><BR>
```

6. Choose OK, then preview the report. The report should look like the one shown in Figure 1-35.

As you can see, using the text element with embedded HTML enables you to:
- Use different formatting for each line in a multiline text block.
- Insert dynamic values, such as the current date.

Alternatively, you can use:
- Two label elements to display the first and second lines of static text
- A data element to display the third line that contains the dynamic value

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/iv-AddingInteractiveViewingFeaturesIntro.html

## Adding Interactive Viewing Features

Some reports are long and complex, which can make it difficult for readers to locate and use the information that they need. If these reports will be viewed online, you can add interactive features that help users to navigate and explore reports.

Hyperlinks and tables of contents offer different ways for a user to find information or drill down to more detailed data. Interactive chart features enable you to customize the data that a chart displays and provide links to additional information. When designing an HTML report, you can add interactive elements common to web pages, such as buttons and check boxes.

Not all report output formats support every interactive viewing feature. Output formats, such as PPT, XLS, and DOC, provide limited support. For example, interactive charts are available only in the BIRT report viewer; the table of contents appears only in the report viewer and in PDF; interactive web page elements apply to HTML reports only.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/iv-HowToCreateAHyperlinkToLinkTwoSections.html

#### How to create a hyperlink that links two sections in a report

1. Select the source report element, then perform one of the following tasks:
  - For a data, label, or image element, In Property Editor, under Properties, choose Hyperlink. In the Hyperlink page, shown in Figure 18-2, choose Edit to open Hyperlink Options.
  - For a chart, perform the following steps to open Hyperlink Options:
    1. Double-click the chart to open the chart builder.
    2. Select Format Chart, then choose the chart element for which to define a hyperlink. The chart element can be a value series, the chart area, the legend, the x- and y-axis, or a title.
    3. Choose Interactivity. In the interactivity editor, in Action, select Hyperlink. Choose Add.
    4. Choose Edit Base URL to open Hyperlink Options.
2. In Hyperlink Options, complete the following tasks:
  1. In Select Hyperlink Type, select Internal Bookmark.
  2. Choose one of the following procedures:
    - In Bookmark, select a bookmark from the drop-down list. The list displays all the bookmarks defined for the report. The bookmark you select appears in both Bookmark and Linked Expression.
    - In Linked Expression, choose the expression builder button, then build an expression.

  3. Choose OK.
3. Preview the report and test the hyperlink. In the previewer and the report viewer, a data or label element with a hyperlink appears as blue underlined text, and an image has a blue border. For a chart, a hyperlink does not have a different appearance, but a cursor shaped like a hand appears when you hover the mouse pointer over a hyperlink.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/iv-HowToCreateATOCEntry.html

#### How to create a table of contents entry

To include a table of contents entry for a report element, type an expression for the Table of Contents property.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/iv-HowToDefineABookmark.html

#### How to define a bookmark

1. Select the target report element.
2. In Property Editor, under Properties, choose Bookmark.
3. In Bookmark, type the name of the bookmark, or create an expression. You can use any bookmark name that does not start with "__TOC_." This string is reserved for internal use by BIRT.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/iv-HowToLinkTwoReports.html

#### How to link two reports

1. In the source report, select the source report element. Property Editor displays the properties of the selected report element.
2. In Property Editor, under Properties, select Hyperlink. The hyperlink properties appear.
3. Choose Edit.
4. In Hyperlink Options, complete the following tasks:
  1. In Select hyperlink type, choose Drill-through.
  2. In Select a target report, complete one of the following tasks:
    - Select Report Design then choose the Browse For File button and navigate to the target report design.
    - Select Report Document then choose the Browse For File button and navigate to the target report document.

If the target report has parameters, Report Parameters is enabled.
  3. To set the value for a report parameter in the target report, perform the following steps:
    1. Select the field below the Parameters column heading.
    2. Select a parameter name from the drop-down list in this field.
    3. Select the field below the Required column heading. A check mark appears if the target report requires a value for this parameter.
    4. Select the field below the Values column heading.
    5. Type an expression in this field, or choose the ellipsis button to build an expression.

To set the values for remaining parameters in the target report design, perform these steps in further empty rows in Report Parameters.
  4. In Select a target anchor, complete one of the following tasks:
    - Select Target Bookmark then select a bookmark from the drop-down list.
    - Select Table of Contents Entry in Target Report then select a table of contents entry from the drop-down list.
  5. In Create a link expression that matches the target bookmark, choose the expression builder button and build an expression, for example, row["CUSTOMERNAME"].
  6. In Show target report in, select an option indicating the window or frame in which to display the target report.
  7. To choose an output format that is not HTML, select Format the target report in. Then, in Format the target report in, select one of the available options.
  8. In Tool Tip, type a help message that describes the hyperlink. This message appears when the user places the mouse pointer over the hyperlink.

Choose OK.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lay-HowToAddARowOrColumn.html

#### How to add a row or column

1. In the layout editor, hover the mouse pointer over the bottom left corner of the grid until you see the Grid tab, then choose the tab. Guide cells appear at the top and left side of the grid.
2. Right-click the guide cell in line with the space where you want to add a row or column.
3. Choose one of the following items from the context menu to add a row or column in the desired location:
  - Insert>Row>Above
  - Insert>Row>Below
  - Insert>Column to the Right
  - Insert>Column to the Left

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lay-HowToBindADataSetToATable.html

#### How to bind a data set to a table

1. In the layout editor, hover the mouse pointer over the bottom left corner of the table until the Table tab appears, then choose the tab.
2. Choose the Binding tab at the top of Property Editor. The Data Set field shows either the name of the data set that is currently bound to the table or None if no data set is bound to the table.
3. From the Data Set drop-down list, select a data set. BIRT Report Designer binds the data set to the table. It also creates a column binding for each data set field. Elements placed in the table can now access all the fields in the data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lay-HowToDeleteARowOrColumn.html

#### How to delete a row or column

1. In the layout editor, hover the mouse pointer over the bottom left corner of the grid until the Grid tab appears, then choose the tab. Guide cells appear at the top and left side of the grid.
2. Right-click the guide cell of the row or column to delete, then choose Delete from the context menu. If the row or column contains elements, the elements are also deleted.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lay-HowToInsertALinkedImage.html

#### How to insert a linked image

1. Drag the image element from the palette, and drop it in the desired location on the page. Edit Image Item appears.
2. To link to an image stored in the resource folder:
  1. In Select Image from, select Image file in shared resources.
  2. Choose Browse to find the image file in the designated resource folder.
  3. Select the image file, and choose OK.
  4. Choose Insert to insert the image in the report.
3. To link to images for which URIs are stored in a database, use the following procedure. The procedure assumes you have already created a data set that includes the field, which stores the URIs to the images.
  1. In Edit Image Item, in Select Image from, select URI.
  2. Under Enter URI, choose the expression builder button.
  3. In the expression builder, select the data set field that stores the locations of the images, then choose OK.

In Edit Image Item, Enter URI displays the expression that refers to the data set field.
  4. Choose Insert to insert the image in the report.
4. To link to an image stored in any other location:
  1. In Edit Image Item, in Select Image from, select URI.
  2. Under Enter URI, specify the location of the image file, using one of the following methods:
    - To type a specific URL, choose the arrow button next to the expression builder button, and choose Constant. Type the URL.

The following is an example of a URL for a file in a remote location:
```
http://mysite.com/images/companylogo.jpg
```

The following is an example of a URI for a file that is on the local file system:
```
file:///c:/myprojects/images/companylogo.jpg
```

Specify a local file system location only for testing in the early stages of report development. A deployed report cannot access resources on a local machine.
    - To specify an expression that evaluates to a URL at report run time, choose the expression builder button to construct the expression.
  3. Choose Insert to insert the image in the report.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lay-HowToInsertAnEmbeddedImage.html

#### How to insert an embedded image

1. Drag the image element from the palette, and drop it in the desired location on the page.
2. In Edit Image Item, in Select Image from, select Embedded image. If you previously inserted an image, Edit Image Item displays the name and a preview of that image.
3. To embed a new image, choose Add Image.
4. In Open Image File, find and select the image to embed, then choose Open. Edit Image Item displays the image.
5. Choose OK. The image appears on the page.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lay-HowToInsertImagesThatAreStoredInADataSource.html

#### How to insert images that are stored in a data source

1. In Data Explorer, create a data set that includes the image field.
2. In the layout editor, insert a table element on the page.
3. Bind the table to the data set in the following manner:
  1. Select the table and, in Property Editor, choose Binding.
  2. In the Binding page, in Data Set, choose the data set that contains the image field. BIRT creates a column binding for each field in the data set.
4. Drag the image element from the palette, and drop it in the detail row of the table.
5. In Edit Image Item, select Dynamic image.
6. Choose Select Image Data. Select Data Binding displays the column bindings available to the image element. The image element has access to all the column bindings defined for the table, its container.
7. Select the column binding that references the image field by clicking the check box next to the column binding. Choose OK.

In Edit Image Item, under Enter dynamic image expression, an expression that refers to the selected column binding appears.
8. Choose OK. The image element appears on the page in the layout editor. It shows an X. The actual images appear only when the report is generated.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lay-LayingOutAReport.html

## Laying Out a Report

Before you begin to lay out a report, verify in Data Explorer that the data set or data sets return the data that you want to use in your report. In many cases, the layout of a report is driven by the data.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lib-BuildingASharedDevelopmentFrameworkIntro.html

## Building a Shared Development Framework

Previous sections describe how to create and use data sources and data sets and lay out and format report items. A single report developer with a requirement for only a few reports can use these approaches effectively. For a larger project, either one with more developers or one that requires more reports, many designs need to use the same elements or layouts.

To support creating and maintaining standard formats, building reports in collaboration with other report developers, and avoiding error-prone, repetitious design tasks, BIRT uses the following file types:
- A library

The main purpose of a library is to provide developers of report designs with a shared repository of predesigned report elements and styles. The file-name extension for a library file is .rptlibrary. BIRT locates libraries in the resource folder.

A library is a dynamic component of a report design. When a library developer makes changes to a library, the report design synchronizes itself with the changed library. In this way, changes propagate easily within a suite of report designs.

A library stores customized report elements, such as data sources, visual report items, styles, and master pages. Use a library in a report design to access the customized elements. You can use multiple libraries in a single report design. By using multiple libraries, you can separate the styles and functionality that different projects or processes need.
- A template

The main purpose of a template is to provide a standard start position for a new report design. As such, the structure of a template file is identical to the structure of a report design file. The file-name extension for a template file is .rpttemplate. BIRT locates templates in the template folder.

A template is a static framework on which to build a new report design. A report design derived from a template modifies a copy of that template. For this reason, a report design can derive from only one template. Because report designs use copies of the template, when a template developer changes a template, report designs based on that template do not automatically reflect those changes.

A template provides a structure for a standard report layout. A template can contain visual report items that appear in the report's layout, data sources and data sets, and master page layouts. A template uses libraries in the same way that a report design does. BIRT Report Designer provides a set of standard templates, such as Simple Listing and Grouped Listing report templates.
- A CSS file

This type of file provides styles for formatting items in a report, similar to the formatting of items on a web page.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lib-HowToAddAnElementToALibrary.html

#### How to add an element to a library

Creating an element in a library uses the same wizards and dialogs as creating an element in a report design. After you add an element to a library, you make changes to it in the same way as you do in a report design.

Open or create a library. Using Data Explorer, create any required data sources, data sets, data cubes, and report parameters. To add a report item, drag an item from the palette to Report Items in Outline. The new item appears both in Report Items and in the layout editor.

To add a style, in the Outline view, expand the Themes node. Right-click a theme. Then, choose New Style.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lib-HowToCreateATemplateReportItem.html

#### How to create a template report item

1. Open or create a template.
2. Add a report item to the layout, or select an existing item in the layout. For example,
3. In the layout editor, right-click the report item, for example the text item. Choose Create Template Report Item.
4. In Create Template Report Item, type instructions to the report developer. These instructions explain how to use the report item.

Choose OK. The report item now appears in the layout as a template report item. The template report item displays an icon appropriate to the type of report item and the instructions you provided and in Outline, the report item's icon changes to be a template item icon.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lib-HowToDropAThemeFromAReportDesign.html

#### How to drop a theme from a report design

To drop a theme, change the Theme property of the report root item.
1. In the Outline view, select the report root item. The report design's properties appear in Property Editor.
2. In Property Editor, select None from the list in Themes.

Now, the theme that the report design uses is None, which means that it uses only its own styles or styles from an included CSS file, not styles from a theme in a library.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lib-HowToPublishATemplate.html

#### How to publish a template

1. Open the report template.
2. Click in a blank area of the layout editor. The template's properties appear in the Property Editor.
3. To set the image that appears in the New Report wizard to a thumbnail or an image file on the file system, perform the following steps:
  1. In the Property Editor, next to Thumbnail, choose the ellipsis button.
  2. In Manage Thumbnail, specify the thumbnail for the template by performing one of the following steps:
    - Select Generate from the report. Then, choose Generate.
    - Select Browse from file system. Then, choose Browse. In Select an image file, navigate to and select the thumbnail image for the template. Then, choose Open.
    - Select Import from shared resources. Then, choose Import. In Select an image file, navigate to and select the thumbnail image for the template. Then, choose OK.

The thumbnail image appears in Manage Thumbnail.
  3. In Manage Thumbnail, choose OK. The name of the thumbnail appears in the Thumbnail property in the Property Editor.
  4. Save the report template.
4. Choose File>Register Template with New Report Wizard.
5. In Publish to Template Folder, check the properties. Make any corrections to the display name and description.
6. To change the template image, choose Browse. Then, select an image from the available resources and choose OK.
7. Choose Finish.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lib-HowToSetAThemeForAReportDesign.html

#### How to set a theme for a report design

1. In Resource Explorer, expand the library that contains the theme. Expand the Themes node in the library.
2. In the layout editor, click a blank area of the report. Then, drag a theme use from Resource Explorer and drop it in the layout editor. Any predefined styles in the theme take effect in the report design immediately. The appearance of any report items in the layout editor changes to match the styles in the theme. The library appears in the Libraries node of the Outline view.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lib-HowToSetUpATemplateFolder.html

#### How to set up a template folder

1. From the Eclipse main menu, choose Window>Preferences.
2. In Preferences, expand Report Design, and choose Template.
3. To navigate to the template folder, choose Select and select a folder. Then, choose OK.
4. In Preferences, choose OK.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/lib-HowToUseATemplateReportItem.html

#### How to use a template report item

To use a template report item, you must create a report design from a template that contains a template report item.
1. Create a report design. In the New Report wizard, choose the Chart and Listing predefined template.
2. Perform the steps in the cheat sheet adjacent to the layout editor. The final instruction is to edit the chart. This template item appears in the layout with an appropriate icon and instructional text. The text supplements the instructions in the cheat sheet. In this case, the instructions are similar.

When you double-click the template report item, BIRT changes the template report item to a standard report item. The chart now appears as a standard chart element in the layout.
3. Double-click the chart element. The chart builder appears.
4. Set up the chart as described earlier in this online help.
5. To discard the changes that you made to the chart, right-click the chart element, and choose Undo Edit Chart.
6. Right-click the chart element again, and choose Undo Transfer to Report Item. The chart now appears as the original template report item.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/loc-HowToAssignAResourceFileToAReport.html

#### How to assign a resource file to a report

1. In the layout editor, select the report by clicking in an empty area on the report page.
2. In Property Editor, under Properties, choose Resources. Property Editor displays the Resources page.
3. Choose Add File, next to Properties Files.
4. In Browse Resource Files, indicate which resource file to use by completing one of the following tasks:
  - To use a resource file that currently exists in the resource folder, select the resource file displayed under Shared Resources.
  - To create a new resource file using BIRT Report Designer, select a folder. In New File Name, type a name for the new resource file, such as CustomerReportResources.properties. You must type the .properties file-name extension.
5. Choose OK.

The name of the resource file appears in Properties Files in the Resources page of Property Editor. The report uses the selected resource file. You can specify a different resource file to use at any time. You can also delete a resource file by choosing Remove File in the Resources page.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/loc-HowToAssignAnExistingResourceKeyToALabel.html

#### How to assign an existing resource key to a label or text element

1. In the layout editor, select the label or text element that contains the text to localize.
2. In Property Editor, under Properties, choose Localization.
3. Choose Browse next to the Text key field. This button is enabled only if you have already assigned a resource file to the report.

Select Key displays the current list of keys and values that are defined in the resource file that the report uses.
4. Select the key to assign to the label or text element, then choose OK. In the layout editor, the label or text element displays the value that corresponds to the key.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/loc-HowToPreviewAReportInADifferentLocale.html

#### How to preview a report in a different locale

1. Choose Window>Preferences.
2. On the left side of the dialog, expand Report Design, then choose Preview. The preview properties appear.
3. In Choose your locale, select a locale in which to preview the report, then choose OK. The selected locale applies only to previewed reports. It does not change the locale that your machine uses, nor does it change the localized text that appears in the report design.
4. Preview the report. The localized text appears in the language for the selected locale.
5. To preview the report in another language, repeat the previous steps to select a new locale.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/loc-LocalizingTextIntro.html

## Localizing Text

When inserting label and text elements, you typically type the text that you want the report to display. Use literal, or static, text if a report will always be viewed in one language or locale. If, however, a report will be translated into multiple languages or regional dialects, use resource keys rather than static text. The resource keys are translated, or localized, in resource files.

If you are not familiar with resource keys or resource files, think of resource keys as variables, and resource files as text files in which the variables are set to their values. If a report needs to appear in three languages, create three resource files to define text values for each language. When a report runs, BIRT uses the machine's current locale, the resource keys, and the resource files to find the appropriate text value to display.

You can specify resource keys for the following items:
- Static text in label, text, and chart elements. For example, you can localize report titles, column headings, chart titles, and other static labels.
- Display names of data set fields or computed fields. These names appear in the report design.
- Text values that come from a data set field. Data values of date or number type do not need to be localized. BIRT automatically displays numbers and dates according to the locale to which the report user's machine is configured.
- Prompt text and help text associated with report parameters.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/mp-DesigningAMultipageReportIntro.html

## Designing a Multipage Report

Most reports display and print on multiple pages. When designing a report, consider how a multipage report displays and prints. For example, you can design a report so that page breaks occur at logical places. For a report that contains a series of subreports, you can specify page breaks to start each subreport on a new page.

You can also design a page layout that enhances the report's appearance and usability. A page layout specifies the style of the pages that display report data. For example, you can specify that all pages display the report title in the top left corner, the company logo in the top right corner, a page number in the bottom right corner, and a report-generation date in the bottom left corner. You can also design special effects, such as a watermark that appears in the background. To design a page layout, customize the report's master page.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/mp-HowToDisplayTextInTheHeaderAndFooter.html

#### How to display text in the header and footer

1. In the layout editor, choose the Master Page tab. The layout editor displays the master page. The palette displays additional elements under AutoText, specifically for use in the master page.
2. To display a single text element in the header or footer, drag the desired element from the palette, and drop it in the header or footer. For example, to display the page number, insert either the Page element or the Page n of m element.
3. To display multiple text elements in the header or footer:
  1. Insert the grid element in the header. If inserting in the footer, delete the date element from the default footer first.
  2. In Insert Grid, specify the number of columns and rows for the grid. For example, to display two text elements on the same line, specify 2 columns and 1 row.
  3. Insert each text element in a grid cell.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/mp-HowToExcludeHeaderContentFromFirstPage.html

#### How to exclude header content from the first page

1. In the layout editor, choose Master Page. The layout editor displays the master page.
2. In Property Editor, choose Header/Footer. Property Editor displays the header and footer properties.
3. Deselect Show header on first.
4. Choose Preview to verify the report output. If the report contains more than one page, the header content appears on all pages except the first.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/mp-HowToSpecifyAHeaderOrFooterSize.html

#### How to specify a header or footer size

1. In the layout editor, choose the Master Page tab. The layout editor displays the master page.
2. In Property Editor, choose General properties. Property Editor displays the master page's general properties.
3. Specify a size for the header height, the footer height, or both.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/rp-EnablingTheUserToFilterData.html

## Enabling the User to Filter Data

When you create a report, you build a data set and typically specify filter criteria to display a certain set of data in the report. When a user views the report, the user sees the information that you selected. As users become familiar with the report and recognize its potential as an analytical tool, they may want to view the data in different ways. For example, in a sales report, a user may want to view only sales in a particular region, or sales over a certain amount, or sales that closed in the last 30 days.

The solution for this type of ad hoc reporting requirement is for the report to prompt the user to provide information that determines what data to display. You make this solution available by creating report parameters.

To enable users to filter database data, complete the following tasks in the recommended order. For detailed information about these tasks, see the corresponding topics later in this section.
- Create report parameters to prompt the user to specify values that determine what rows to retrieve.
- Insert parameter markers in the SQL query.
- Create a data set parameter to supply a value for each parameter marker.
- Bind the data set parameter to the report parameter, so that the data set parameter gets the user-specified value from the report parameter and passes it to the SQL query.
- Determine how to present the report parameters.
- Test the report parameters.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/rp-HowToCreateABasicReportParameter.html

#### How to create a basic report parameter

1. In Data Explorer, right-click Report Parameters, and choose New Parameter.

New Parameter appears.
2. Specify the following basic properties:
  1. In Name, type a name for the parameter. It is good practice to use a prefix, such as RP, in the name to help distinguish report parameters from other parameter types, such as data set parameters. For example, a report parameter used to filter on a quantityinstock field might be named RP_quantityinstock. The value you specify in Name appears as the prompt to the report user if you do not specify a value for the next property, Prompt text. Rather than specify only a Name value for the parameter, you should use a technically descriptive value in Name, and provide a user-friendly value in Prompt text.
  2. In Data type, select a data type for the parameter.

The data type that you select for the report parameter determines the formatting options that are available if you choose to provide a default value or a list of values for the report parameter. The data type of the parameter does not have to match the data type of the field in the data source. Values in an orderID field, for example, can be stored as integers in the data source, but the report parameter that is associated with this field can be of string type.
  3. Choose OK.

The parameter appears under Report Parameters in Data Explorer.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/rp-HowToDefineADataSetParameter.html

#### How to insert a parameter marker in the SQL query

This procedure assumes that you already created a data set.
1. In Data Explorer, right-click the data set for which you want to edit the query, then choose Edit. Edit Data Set displays the query.
2. Add a WHERE clause with one or more parameters, as shown in the following examples:
```
WHERE quantityinstock < ?
WHERE quantityinstock <= ? AND productvendor = ?
WHERE quantityinstock <= ? OR productline LIKE ?
```

At this point, you are ready to define a data set parameter for each ? parameter marker. The next section describes this task.

#### How to define a data set parameter

This procedure assumes that you already inserted a parameter marker in the SQL query.
1. In Data Explorer, double-click the data set for which you want to create parameters. Edit Data Set displays the query.
2. Choose Parameters. Edit Data Set displays the Parameters page. This page displays placeholder data set parameters, which BIRT Report Designer creates for each ? parameter marker in the WHERE clause of the query.
3. Edit each data set parameter. Select a parameter and choose Edit.
4. In Edit Parameter, specify the following information:
  1. In Name, type a name for the data set parameter. It is good practice to use a prefix, such as DSP, to differentiate the data set parameter from other parameter types, such as report parameters.
  2. In Data type, select a data type for the parameter.
  3. In Direction, choose Input. This value means that the parameter is an input parameter.
  4. In Linked To Report Parameter, select the report parameter to bind to this data set parameter.

  5. Choose OK.
5. Repeat steps 3 and 4 to define additional data set parameters for any other parameter markers in the SQL query.
6. To save the changes to the data set, choose OK.
7. Test the parameters to verify that the query is updated with user-specified values and that the report shows the results you expect.
  1. Choose Preview.
  2. If Enter Parameters does not appear, choose Refresh Report.

Enter Parameters displays all the report parameters you created. The parameter names appear because values were not supplied for the Prompt text property.
  3. Specify a value for each parameter, then choose OK.

If you completed all the tasks that were described earlier in this section, the WHERE clause of the query incorporates the specified values, and the report displays the rows that match the WHERE clause.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/rp-HowToUpdateAFilterConditionDynamicallyWhenTheReportRuns.html

#### How to update a filter condition dynamically when the report runs

This procedure assumes that you already created a report design that contains a table or list to display data from a data set and uses one or more report parameters. This procedure uses the parameter to filter the values that the table displays.
1. In the layout editor, select the table element or list element to filter.
2. In Property Editor, choose the Filters tab.
3. Choose Add to create a new filter condition.
4. In New Filter Condition, specify the filter condition.
  1. In the first field, select a field from the drop-down list. Alternatively, open the expression builder to create a more complex expression.
  2. In the second field, select an operator from the drop-down list.
  3. In the third field, specify the name of the report parameter that you created. You can use the expression builder to select the report parameter from the list of report parameters in the report design.

Choose OK to apply the expression to the filter condition. New Filter Condition displays the completed filter condition.
  4. Choose OK to save the filter condition.

The filter condition appears on the Filters page in Property Editor.
5. Preview the report.

Enter Parameters appears and displays the report parameters that you created.
6. Specify values for the report parameters, then choose OK.

The report displays data that matches the values that you specified.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sg-DisplayCreditLimitRangesInTheTableOfContents.html

### Task 10: Display credit limit ranges in the table of contents

Rather than display the first value of each credit limit group, the table of contents makes more sense if it displays the same credit limit range values as the report. You accomplish this task by using the same JavaScript expression that you used previously to display credit limit ranges (0 - 49999, 50000 - 99999, and so on) in the group header.
1. Return to BIRT Report Designer.
2. In the layout editor, select the table, then choose the Groups tab in Property Editor.
3. Double-click credit_group in the list of groups.

Edit Group, shown in Figure 7-30, displays the properties of the group. Under Table of Contents, Item Expression is set, by default, to the grouping field, row["CREDITLIMIT"].
4. Choose the expression builder button, and, in the expression builder, replace the row["CREDITLIMIT"] expression with the following expression. This expression is the same column-binding expression that is used by the data element, [CREDIT_GRP_HEADER], in the group header. Rather than typing the expression again, you can copy it from the data element and paste it here.
```
for(i=50000; i<300000; i+=50000){
if( row["CREDITLIMIT"] < i ){
rangeStart = i-50000;
rangeEnd = i-1;
break;
}
}
displayString = rangeStart + " - " + rangeEnd;
```

Choose OK to save the expression.
5. Choose OK to save the edits to the group.
6. Preview the report in the report viewer to verify the change in the table of contents. The table of contents displays the credit limit ranges.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sg-DisplayTheNumberOfCustomersTextOnOneLine.html

### Task 8: Format the report

Now that the report displays the correct data, focus on improving the report's appearance. You perform the following tasks in this section:
- Adjust the column widths.
- Remove credit limit data from the detail rows.
- Display group headings on the first row of each group.
- Separate each group with a line.
- Display the number of customers text on one line.

#### Adjust the column widths

When you insert a table, BIRT creates columns with equal widths. In this report, you can improve the layout by decreasing the width of the credit limit column, and increasing the width of the customer column. If you view the entire report, you see that some of the customer names extend to the edge of the column and one name is truncated.
1. Choose Layout to return to the layout editor.
2. Select the table.
3. Select the first column and decrease its width to 1.25 inches either by dragging the column boundary or setting its Width property.

By decreasing the width of the first column, the width of the second column increases.
4. Preview the report.

The spacing of data is improved.

#### Remove credit limit data from the detail rows

To verify that data appears in the correct credit limit groups, it is useful to display each customer's credit limit. Now that you have verified the data, delete the individual credit limit information from the report.
1. Choose Layout to return to the layout editor.
2. Delete the [CREDITLIMIT] data element from the detail row.
3. Preview the report. It should look like the one shown in Figure 7-22.

#### Display group headings on the first row of each group

The credit limit group headings appear in their own rows, above the detail rows of each group. In this procedure, drop the group headings so that they appear in the first detail row of each group.
1. Choose Layout to return to the layout editor.
2. Select the cell that contains the group heading. Be sure to select the cell and not the data element in the cell.
3. In the General properties of Property Editor, set Drop to Detail. In the report design, the group heading still appears above the detail row because technically the element is still in the group header row.
4. Preview the report. The group headings appear in the first row of each group.

#### Separate each group with a line

Drawing a line to separate each group makes it easier to see each data group.
1. Choose Layout to return to the layout editor.
2. Select all the cells in the group footer row. To select multiple cells, press the Shift key as you click each cell.
3. In Property Editor, under Properties, choose Border, then set the border properties, as follows:
  - Set Style to a solid line.
  - Set Color to Black.
  - Set Width to Thin.
  - Choose the button that shows the bottom border.
4. Add more space between the line and text above it. While the cells are still selected, choose the Padding properties in Property Editor, and set Bottom to 6.0 points.
5. Preview the report. A line appears at the end of each group.

#### Display the number of customers text on one line

The text at the top of the table appears centered within the first column. In this procedure, you format the text so that it appears left-aligned and on one line.
1. Choose Layout to return to the layout editor.
2. Using Shift-click, select the first and second cells in the top table header row.
3. Right-click the selected cells, and choose Merge Cells.
4. Select the [CUSTOMER_TOTAL] element in the merged cell, and in the General properties of the Property Editor, choose the B button and the Left button.
5. Preview the report. It should look like the one shown in Figure 7-28.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sg-DisplayTheTotalNumberOfCustomersInTheReport.html

### Task 7: Display aggregate information

One of the benefits of grouping data is that you can add summary information at the beginning or end of each group. Summary information is also known as aggregate information. In this procedure, add the following aggregate information to the report:
- The number of customers in each group
- The number of all customers listed in the report

#### Display the number of customers in each group

1. Choose Layout to return to the layout editor.
2. In the palette, under Quick Tools, drag an aggregation element and drop it in the second cell in the group footer row. Elements that are in the group footer appear at the end of every group.
3. In Aggregation Builder, specify the following values:
  1. In Column Binding Name, type the following name:
```
GRP_TOTAL_CUSTOMERS
```

  2. In Function, select COUNT. BIRT selects the appropriate data type, integer.
  3. In Aggregate On, select Group and credit_group. This value indicates that the COUNT function returns the number of rows in each credit limit group.

  4. Choose OK. In the report design, shown in Figure 7-11, the aggregation element displays the sigma symbol followed by the column binding name.
```
[GRP_TOTAL_CUSTOMER]
```

4. Preview the report. The report displays the number of customers at the end of each group.
5. Choose Layout to return to the layout editor.
6. Instead of displaying just the number of customers in each group, display the following text before the total:
```
Customers:
```

  1. Drag a text element from the palette, and drop it in the first cell in the group footer row.
  2. In Edit Text Item, select HTML from the drop-down list that displays Auto.
  3. Specify the following text in the text area, shown in Figure 7-13:
```
Customers: <VALUE-OF>row["GRP_TOTAL_CUSTOMERS"]</VALUE-OF>
```

In a text element, the  tag supports the display of dynamic data. The expression, row["GRP_TOTAL_CUSTOMERS"], is a reference to the column binding you created to return the number of customers in each credit limit group.
  4. Choose OK to save the edits to the text element.
7. Preview the report.
8. Scroll to the bottom of the first credit limit group. The report should look like the one shown in Figure 7-14. The group footer displays the following information:
```
Customers: 37 37
```

9. Choose Layout to return to the layout editor.
10. Delete the aggregation element from the second cell in the group footer row to remove the second total, which is now redundant.

#### Display the total number of customers in the report

In the previous procedure, you added aggregate data by inserting the aggregation element from the palette. This time, you add aggregate data by creating a column binding through the table's Binding page.
1. Select the table.
2. In Property Editor, choose the Binding tab. The Binding page, displays all the column bindings used by elements in the table.
3. Choose Add Aggregation to create a new column binding that defines an aggregate expression.
4. In Aggregation Builder, specify the following values:
  1. In Column Binding Name, type the following name:
```
TOTAL_CUSTOMERS
```

  2. In Function, select COUNT.
  3. In Aggregate On, select Table. This value indicates that the COUNT function returns the number of rows in the table.
  4. Choose OK. The new column binding, TOTAL_CUSTOMERS, is available for use by any element in the table.
5. Select the table, if necessary. Guide cells appear at the top and left side of the table.
6. Right-click the guide cell on the left of the first row, Table - Header, then choose Insert>Row>Above. A new table header row appears above the row that displays the column headings. The new row appears in color because it inherits the properties of the row below it.
7. Select the new row. In Property Editor, under Properties, in General, set Background color to white.
8. Drag a data element from the palette, and drop it in the first cell in the new table header row.
9. In New Data Binding, create a new column binding:
  1. In Column Binding Name, type the following name:
```
CUSTOMER_TOTAL
```

  2. In Data Type, use the default, String.
  3. In Expression, choose the expression builder button.
  4. In the expression builder:
    - Type the following text:
```
"Number of customers: " +
```

    - In the lower pane of the expression builder, select Available Column Bindings, select Table, then double-click TOTAL_CUSTOMERS, the column binding you created to get the number of customers in the table. The expression, row["TOTAL_CUSTOMERS"] appears after the text you typed in the text area.
    - Choose OK. The expression appears in the Expression field on New Data Binding, shown in Figure 7-18.
  5. Choose OK to save the column binding. The report design should look like the one shown in Figure 7-19.
10. Preview the report. The report displays the number of customers at the beginning of the table. The text is centered within the column. You re-format this text later.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sg-PreviewTheReportInTheBIRTReportViewer.html

### Task 9: Preview the report in the BIRT report viewer

So far, you have been checking the report output in the BIRT Report Designer previewer. This time, use the report viewer to see what the report looks like when it is deployed. The report viewer provides additional functionality, including the capability to navigate to specific sections of a report using a table of contents. When a report contains groups, BIRT generates a table of contents, using the group values to show the hierarchy of the report.
1. Choose Run>View Report>In Web Viewer. The report appears in the report viewer.
2. Choose the table of contents button in the toolbar to display the table of contents. The table of contents displays the first value in each of the four credit limit groups. When you select a value, the report displays the corresponding section of the report. If you select 113000, for example, the report shows the customer rows in the 100000 - 149999 credit limit range.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sg-SortingAndGroupingData.html

## Sorting and Grouping Data

When you first create a report and preview the data, the report displays the data in the order in which the data source returns it. The order varies based on how data was entered in the data source and how you joined tables in the query.

In most cases, you will want to change the order in which data appears in a report. A customer phone list, for example, is easier to use if it is in alphabetical order. A sales report is more useful if it presents sales figures from highest to lowest, or the reverse, depending on whether the focus is on top or low performers.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sg-Tut2GroupingReportDataIntro.html

## Tutorial 2: Grouping report data

This tutorial provides instructions for grouping customer data by credit limit. It uses the report from Tutorial 1: "Building a simple listing report." The first tutorial shows how to build a simple report that lists customers in alphabetical order. This report builds on the first one and organizes customers into credit limit groups of $50,000.00, such as 0-49999, 50000-99999, 100000-149999, and so on.

In this tutorial, you perform the following tasks:
- Open the report design.
- Save the report as a new file.
- Add the credit limit field to the data set.
- Add credit limit data to the report.
- Group customer data by credit limit.
- Display credit limit ranges in the group header.
- Display aggregate information.
- Format the report.
- Preview the report in the BIRT report viewer.
- Display credit limit ranges in the table of contents.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sg-TutT1OpenTheReportDesign.html

### Task 1: Open the report design

In the first tutorial, you created Customers.rptdesign in a project folder named My Reports. Open that report using one of the following procedures depending on the designer you are using:
- In BIRT Report Designer, open the file through Navigator, using the following steps:
  1. If necessary, open Navigator by choosing Window>Show View>Navigator. Navigator shows all the project folders and report files you create.
  2. Navigate to the My Reports folder, then double-click Customers.rptdesign.
- In BIRT RCP Report Designer, use the main menu to open the file.
  1. Choose File>Open File.
  2. Navigate to and select Customers.rptdesign, then choose Open.

The file opens in the layout editor.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sg-TutT2SaveTheReportAsANewFile.html

### Task 2: Save the report as a new file

Rather than editing directly the report created in the first tutorial, save Customers.rptdesign as a new file. This approach ensures you have a file to return to if you have problems completing this tutorial.
1. Choose File>Save As. Save As displays the file's current name and location.
2. In File name, change Customers.rptdesign to Customers_grouped.rptdesign, then choose Finish. BIRT Report Designer makes a copy of Customers.rptdesign. The new report appears in the layout editor.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sg-TutT3AddTheCreditLimitFieldToTheDataSet.html

### Task 3: Add the credit limit field to the data set

In order for the report to display credit limit data, add the CREDITLIMIT field to the data set.
1. Choose Data Explorer, expand Data Sets, then double-click Customers. Edit Data Set displays the SQL query for the Customers data set.
2. In the query, add a comma (,) after phone.
3. On the next line, add the following text:
```
creditLimit
```

The modified query should look like the one shown in Figure 7-2.
4. Choose Preview Results to verify that the query returns rows that include credit limit information.
5. Choose OK to save the data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sg-TutT4AddCreditLimitDataToTheReport.html

### Task 4: Add credit limit data to the report

Use this procedure to insert the credit limit field in the existing table.
1. In the layout editor, select the table by selecting the Table tab. Guide cells appear at the top and left side of the table.
2. Right-click the guide cell above the first column, then choose Insert>Column to the Left.

A new column appears.
3. Drag the CREDITLIMIT field from Data Explorer, and drop it in the detail row cell next to [CUSTOMERNAME].

In the layout editor, the table displays the added field. The table also shows the label element that the layout editor automatically added to the header row. This label serves as the column heading and displays the field name as static text.
4. Edit the CREDITLIMIT label so that it displays Credit Limit.
5. Format the Credit Limit label to look like the other labels in the table header.
  1. Right-click the Customer label, and select Copy Format.
  2. Right-click the Credit Limit label, and select Paste Format.
6. Preview the report. The report should look like the one shown in Figure 7-5.

Some of the customers have a credit limit of 0. These are new customers who have not yet been approved for a line of credit.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sg-TutT5GroupCustomerDataByCreditLimit.html

### Task 5: Group customer data by credit limit

The report is currently sorted alphabetically by customer name. Recall that in the first tutorial, you specified that the rows in the table be sorted by customer name. In this procedure, you group the data by credit limit in intervals of 50,000. When grouping data, BIRT sorts the rows into groups first, then it sorts the rows within each group, assuming that there is a sort condition specified at the table level. Completing this task sorts the data rows within each credit limit group by customer name.
1. Choose Layout to return to the layout editor.
2. Right-click the Table tab, and choose Insert Group>Above.
3. In New Group, follow these steps to specify grouping by credit limit in intervals of 50000:
  1. In Name, type the following text:
```
credit_group
```

  2. In Group On, select CREDITLIMIT from the drop-down list.
  3. In Interval, select Interval from the drop-down list.
  4. In Range, type 50000.
  5. Use the default values for the other options. Choose OK. The table in the report design displays a group header and a group footer row. The table also shows the data element that the layout editor automatically added to the group header row. This data element serves as the group heading and, in the generated report, displays the first credit limit value of each group.
4. Select the [CREDITLIMIT] data element in the group header row. Do not select the [CREDITLIMIT] data element in the detail row.
5. In Property Editor, under Properties, in General, choose the B button to format the group heading as bold text.
6. Preview the report. Scroll down the report to view all the data. The report organizes data into four credit limit groups. At the beginning of each group, the following numbers appear in bold: 0, 61100, 113000, 227600. These numbers match the first credit limit value of each group. Within each group, customer names are sorted in alphabetical order.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sg-TutT6DisplayCreditLimitRangesInTheGroupHeader.html

### Task 6: Display credit limit ranges in the group header

Rather than display the first value of each group in the group header, the report is easier to navigate if it displays the credit limit range for each group, as follows:
```
0 - 49999
50000 - 99999
100000 - 149999
```

This procedure shows how to write a JavaScript expression to display these credit limit ranges. The procedure also shows how to create a column binding with which to associate the JavaScript expression.
1. Choose Layout to return to the layout editor.
2. Delete the [CREDITLIMIT] data element in the group header.
3. Insert a new data element in its place by right-clicking the cell and choosing Insert>Data. New Data Binding prompts you to create a column binding for the new data element.
4. Specify a name and expression for the column binding. Use the default data type, String.
  1. In Column Binding Name, type the following name:
```
CREDIT_GRP_HEADER
```

  2. Open the expression builder to write a JavaScript expression.
  3. In the expression builder, type the following expression:
```
for(i=50000; i<300000; i+=50000){
if( row["CREDITLIMIT"] < i ){
rangeStart = i-50000;
rangeEnd = i-1;
break;
}
}
displayString = rangeStart + " - " + rangeEnd;
```

Choose OK. The expression appears in the Expression field on New Data Binding.
  4. Choose OK to save the column binding for the data element. In the layout editor, the data element displays the column binding name, [CREDIT_GRP_HEADER].
5. Select the data element. In Property Editor, under Properties, in General, choose B to format the group heading as bold text.
6. Preview the report. The group headers display the credit limit ranges.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-BuildingARptThatContainsSubreportsIntro.html

## Building a Report That Contains Subreports

A report can contain multiple reports called subreports. A subreport is a report that appears inside another report. BIRT supports many ways of arranging subreports within a report, such as:
- Displaying multiple reports, one after another. For example, you can display the top ten customers, top ten sales managers, and top ten products.
- Displaying multiple reports next to one another. For example, you can display general employee information and employee salary history.
- Displaying one report within another. For example, you can display detailed mutual fund performance within general fund information.

BIRT also supports combining any of these configurations. Each subreport can access a different data source, use data from its own set of tables, and specify its own data selection criteria. Subreports can be linked to one another, meaning that the data of one report determines what data appears in the other. Alternatively, subreports can be independent of each other.

Always create, lay out, and test each subreport before creating the next one, and verify that the subreport displays the correct data. If you skip intermediate testing, it can be difficult, if you have problems, to determine which subreport causes an error.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-SubreportsTutorialIntro.html

## Tutorial 3: Building a report containing side-by-side subreports

This section provides step-by-step instructions for building a report that displays a list of customers. For each customer, the report displays order and payment information. The order information and payment information are in separate, adjacent subreports. The customer report is the master report, which is also called the outer report. The orders and payments subreports are the detail reports, which are also called the inner reports.

Each report accesses data from a different table in the sample database, Classic Models. The customer report, orders subreport, and payment subreport use data from the Customers, Orders, and Payments tables, respectively.

A common field, CUSTOMERNUMBER, links the reports. The value of the linking field in the master report determines what data appears in the detail reports. For example, if the customer number in the master report is 173, the detail reports display the order and payment information for the customer whose ID is 173.

In this tutorial, you perform the following tasks:
- Create a new report.
- Build a data source.
- Build a data set for the customer report.
- Build a data set for the orders subreport.
- Build a data set for the payments subreport.
- Create the customer master report.
- Create the orders subreport.
- Link the orders subreport to the customers master report.
- Create the payments subreport.
- Link the payments subreport to the customers master report.
- Display only customers that have orders or payments.
- Display the subreports next to one another.
- View the outline of the report.
- Format the report.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT10LinkPaymentsSubrpttoMasterRpt.html

### Task 10: Link the payments subreport to the customers master report

You link the payments subreport to the customers master report by binding its CustID parameter to the CUSTOMERNUMBER field in the customers report.
1. Choose Layout to resume editing the report.
2. Select the Payments table.
3. In Property Editor, choose the Binding tab.
4. In the Binding page, choose Data Set Parameter Binding. Data Set Parameter Binding displays the CustID parameter. Its value is set to the default, 103, which you specified when you created the data set parameter.
5. Change the parameter value to the CUSTOMERNUMBER field in the customers report.
  1. Select the parameter, then choose Edit. A dialog prompts you specify a parameter value.
  2. Choose the expression builder button that appears on the right of the Value field.
  3. In the expression builder, choose Available Column Bindings, choose List, then double-click CUSTOMERNUMBER. The expression builder displays the expression row["CUSTOMERNUMBER"]. Choose OK to save the expression and close the expression builder.
  4. In Edit data set parameter binding, choose OK to accept the new parameter value. Data Set Parameter Binding displays the new value of row["CUSTOMERNUMBER"] for the CustID parameter.
6. Choose OK to save the changed data set parameter binding.
7. Preview the report. Now the report displays different payment records for different customers. Not all customers have payment records. To display only customers that have payments or orders, you change the query for the customers report.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT11DisplayCustomersWithOrdersOrPayments.html

### Task 11: Display only customers that have orders or payments

The database contains customers that do not have orders or payments. The query for the customers report returns all customers. When you run the report, there are customer rows that show only the column headings for the Orders and Payments tables.

You can exclude customers that do not have orders or payments by changing the query for the customers report.
1. Choose Layout to resume editing the report.
2. In Data Explorer, expand Data Sets, right-click Customers, then choose Edit.
3. Add the following SQL lines to the end of the existing query:
```
WHERE
EXISTS
(SELECT Orders.customerNumber
FROM Orders
WHERE Customers.customerNumber =
Orders.customerNumber)
OR
EXISTS
(SELECT Payments.customerNumber
FROM Payments
WHERE Customers.customerNumber =
Payments.customerNumber)
```

The WHERE EXISTS clause checks the Orders and Payments tables for customerNumber values that match the customerNumber values in the Customers table. Only rows that have matching customerNumber values are selected. The complete query should look like the one shown in Figure 12-24.
4. Choose Preview Results to verify that the query returns rows, then choose OK to save the change to the data set.
5. Preview the report. Scroll down the report to check the output. The report no longer displays customers that do not have orders or payments.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT12DisplaySubrptsNextToOneAnother.html

### Task 12: Display the subreports next to one another

Now that the subreports display the correct data, you can focus on laying out the subreports next to one another. Placing two tables next to one another does not work because BIRT Report Designer creates block-level elements, which means that each element starts on a new line. To display side-by-side tables, you insert the tables in a grid. The grid enables you to align elements easily.
1. Choose Layout to resume editing the report.
2. Drag a grid element from the palette, and drop it into the Detail row, between the [CUSTOMERNAME] data element and the Orders table. Before you drop the grid, make sure the straight cursor appears on the left side of the Orders table.

Insert Grid prompts you to specify the number of columns and rows for the grid.
3. In Number of columns, type 2 and in Number of rows, type 2, then choose OK. A grid with two columns and two rows appears in the layout editor.
4. Move the Orders table to the first cell in the first grid row. To do so, select the Table tab in the bottom left corner of the table, then drag the table and drop it in the grid cell.
5. Move the Payments table to the second grid cell. The report layout should look like the one shown in Figure 12-25.
6. Preview the report. The report should look like the one shown in Figure 12-26.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT13ViewReportOutline.html

### Task 13: View the outline of the report

This report contains several levels of nested elements. At the top-most level is the list element. Within the list is a grid, which contains two tables. Within each table are data elements. The layout editor shows the borders of container elements and data elements, but for a container using several levels of nested elements, it can be difficult to see and select individual elements.

To get a clear view of the hierarchy of elements, use the Outline view. Select Body, then expand each item to view all the elements in the report.

If you have difficulty selecting an element in the layout editor, select the element in the Outline view. When you select an element in Outline, the element is selected in the layout editor.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT14FormatReport.html

### Task 14: Format the report

Now that the report displays the correct data and layout, you can turn your attention to improving the report's appearance. You perform the following tasks to format the report so that it looks like the report shown in Figure 12-1:
- Highlight the customer names.
- Edit and format the column headings.
- Change the date formats.
- Change the number formats.
- Increase the vertical space between elements.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT1CreateNewReport.html

### Task 1: Create a new report

If you are using BIRT Report Designer, this task assumes you have already created a project for your reports. If you are using BIRT RCP Report Designer, there is no requirement for a project.
1. Choose File>New>Report.
2. In New Report, select a project in which to store your report.
3. Type the following text as the file name:
```
Cust_Orders_Payments.rptdesign
```

4. Choose Finish. A blank report appears in the layout editor.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT2BuildDataSource.html

### Task 2: Build a data source

Before you begin designing the report in the layout editor, you create a data source to connect the report to the Classic Models database.
1. Choose Data Explorer.
2. Right-click Data Sources, and choose New Data Source from the context menu.
3. Select Classic Models Inc. Sample Database from the list of data sources, use the default data source name, then choose Next. Connection information about the new data source appears.
4. Choose Finish. BIRT Report Designer creates a new data source that connects to the sample database. The new data source appears within Data Sources in Data Explorer.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT3BuildDataSetForCustomerRpt.html

### Task 3: Build a data set for the customer report

In this procedure, you build a data set to indicate what data to retrieve from the Customers table. The customer report that you create later uses this data set.
1. In Data Explorer, right-click Data Sets, and choose New Data Set.
2. In New Data Set, type the following text for data set name:
```
Customers
```

Use the default values for the other fields.
  - Data Source Selection shows the name of the data source that you created earlier.
  - Data Set Type specifies that the data set uses a SQL SELECT query to retrieve the data.
3. Choose Next.
4. In Query, in Available Items, expand CLASSICMODELS, then expand the Customers table. The columns in the Customers table appear.
5. Use the following SQL SELECT statement to indicate what data to retrieve. You can type the column and table names, or you can drag them from Available Items to the appropriate location in the SELECT statement.
```
SELECT Customers.customerName,
Customers.customerNumber
FROM Customers
```

This statement that you created, which is shown in Figure 12-2, gets values from the CUSTOMERNAME and CUSTOMERNUMBER columns in the Customers table.
6. Choose Finish to save the data set.
7. In Edit Data Set, choose Preview Results to confirm that the query returns the correct data.
8. Choose OK to save the data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT4BuildDataSetForOrdersSubRpt.html

### Task 4: Build a data set for the orders subreport

In this procedure, you build a data set to indicate what data to extract from the Orders table. The orders subreport that you create later uses this data set.
1. In Data Explorer, right-click Data Sets, and choose New Data Set from the context menu.
2. In New Data Set, type the following text for the data set's name:
```
Orders
```

3. Use the default values for the other fields, then choose Next.
4. In Query, in Available Items, expand CLASSICMODELS, then expand the Orders table to display the columns in the table.
5. Use the following SQL SELECT statement to indicate what data to retrieve:
```
SELECT Orders.orderNumber,
Orders.orderDate
FROM Orders
WHERE Orders.customerNumber = ?
```

This statement selects the ORDERNUMBER and ORDERDATE columns from the Orders table. The WHERE clause has a parameter marker for the value of CUSTOMERNUMBER. When the report runs, the orders subreport gets the current CUSTOMERNUMBER value from the customers report.
6. Choose Finish to save the data set.
7. In Edit Data Set, create a data set parameter to supply the CUSTOMERNUMBER value in the WHERE clause.
  1. Choose Parameters from the left side of the window. Edit Data Set displays a default parameter definition.
  2. Choose Edit to modify the parameter definition.
  3. In Edit Parameter, specify the following values:
    - Name: CustID
    - Data Type: Integer
    - Direction: Input
    - Default value: 103

103 is one of the values in the CUSTOMERNUMBER column. A default value is required for BIRT Report Designer to run the query for testing purposes.
    - Linked To Report Parameter: None
  4. Choose OK to confirm your edits to the parameter definition. The parameter definition appears in Edit Data Set.
8. Choose Preview Results to confirm that the query returns the correct data.
9. Choose OK to save the changes to the data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT5BuildDataSetForPaymentsSubRpt.html

### Task 5: Build a data set for the payments subreport

In this procedure, you build a data set to indicate what data to extract from the Payments table. The payments subreport that you create later uses this data set.
1. In Data Explorer, right-click Data Sets, and choose New Data Set from the context menu.
2. In New Data Set, type the following text for the data set's name:
```
Payments
```

3. Use the default values for the other fields, then choose Next.
4. In Query, in Available Items, expand CLASSICMODELS, then expand the Payments table to display the columns in the table.
5. Use the following SQL SELECT statement to indicate what data to retrieve:
```
SELECT Payments.paymentDate,
Payments.amount
FROM Payments
WHERE Payments.customerNumber = ?
```

This statement selects the PAYMENTDATE and AMOUNT columns from the Payments table. The WHERE clause has a parameter marker for the value of CUSTOMERNUMBER. When the report runs, the payments subreport gets the current CUSTOMERNUMBER value from the customers report.
6. Choose Finish to save the data set.
7. In Edit Data Set, create a data set parameter to supply the CUSTOMERNUMBER value for the WHERE clause.
  1. Choose Parameters. Edit Data Set displays a default parameter.
  2. Choose Edit to modify the parameter definition.
  3. In Edit Parameter, specify the following values:
    - Name: CustID
    - Data Type: Integer
    - Direction: Input
    - Default value: 103
    - Linked To Report Parameter: None
  4. Choose OK to confirm your edits to the parameter definition.
8. Choose Preview Results to confirm that the query returns the correct data.
9. Choose OK to save the changes to the data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT6CreateCustomerMasterRpt.html

### Task 6: Create the customer master report

You use a list element to create the master report and organize the orders and payments subreports within it. The list iterates through the customer data rows and creates the related orders and payments subreports for each record. For the sake of simplicity, the customer report displays just the customer name. It can, of course, display additional data, such as customer address, phone number, and credit limit.
1. Drag a list element from the palette, and drop it in the report. The list element appears in the report.
2. Associate, or bind, the list with the Customers data set.
  1. In Property Editor, choose the Binding tab.
  2. In Data Set, select Customers from the drop-down list.

BIRT creates a column binding for each column in the Customers data set.
3. Choose Data Explorer, expand Data Sets, then expand Customers. The columns that you specified in the query appear below Customers.
4. Drag CUSTOMERNAME from Data Explorer, and drop it in the detail area of the list.
5. Preview the report. The report should look like the one shown in Figure 12-10. The report lists all the customer names in the order in which the data set returns them.
6. Sort the customer names in ascending order.
  1. Choose Layout to resume editing the report.
  2. In the layout editor, select the list element. Hover the mouse pointer over the bottom left corner to locate the List tab, then choose the tab.
  3. In Property Editor, choose the Sorting tab.
  4. In the Sort page, choose Add to create a sort expression.
  5. In New Sort Key, specify the following values. Then, choose OK.
    - In Key, select CUSTOMERNAME from the drop-down list.
    - Use the default values for the other fields.
7. Preview the report.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT7CreateOrdersSubRpt.html

### Task 7: Create the orders subreport

The orders subreport lists the orders for each customer in a row and column format. It displays the order number and date of each order. To iterate through the Orders data set rows and display them in a row and column format, you use the table element.
1. Choose Layout to resume editing the report.
2. Drag a table element from the palette, and drop it below the [CUSTOMERNAME] data element, in the detail area.
3. In Insert Table, specify the following values:
  - In Number of columns, type 2.
  - In Number of details, type 1.
  - In Data Set, select Orders from the drop-down list.

Choose OK. A table appears in the detail area of the list.
4. Choose Data Explorer, expand Data Sets, then expand Orders. The columns that you specified in the query appear below Orders.
5. Drag ORDERNUMBER from Data Explorer, and drop it in the first cell of the table's detail row.

In the layout editor, the table cell containing the dropped data set field contains a data element that displays [ORDERNUMBER]. Above this data element is a label element that the layout editor adds to the header row. This label displays the field name as static text and serves as the column heading.
6. Drag ORDERDATE from Data Explorer, and drop it in the second cell in the detail row. The report design should look like the one shown in Figure 12-13.
7. Sort the order rows by order number.
  1. Select the Orders table.
  2. In Property Editor, choose Sorting.
  3. In the Sort page, choose Add to create a sort expression.
  4. In New Sort Key, specify the following values, then choose OK:
    - In Key, select ORDERNUMBER from the drop-down list.
    - Use the default values for the other fields.
8. Preview the report. The report should look like the one shown in Figure 12-14.

The same order records appear for every customer because you specified a default value of 103 for customerNumber when you created the data set parameter, CustID. Using this default value, the orders subreport always displays the order records for customer 103. The solution is to update the value of the CustID parameter dynamically each time the customer row in the master report changes. This procedure is described in the next task.

The column headings appear in bold and are centered because BIRT Report Designer uses the browser's default format for elements placed in a table header. You reformat these elements in a later task.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT8LinkOrdersSubrpttoMasterRpt.html

### Task 8: Link the orders subreport to the customers master report

You link the orders subreport to the customers master report by binding the CustID parameter to the CUSTOMERNUMBER data set field in the customers report. Each time the customers report reaches a new customer row, the CustID parameter is updated with the new CUSTOMERNUMBER value.
1. Choose Layout to resume editing the report.
2. Select the Orders table.
3. In Property Editor, choose Binding.
4. In the Binding page, choose Data Set Parameter Binding.

Data Set Parameter Binding displays the CustID parameter. Its value is set to the default, 103, which you specified when you created the data set parameter.
5. Change the parameter value to the CUSTOMERNUMBER field in the customers report.
  1. Select the parameter, then choose Edit. Edit data set parameter binding, shown in Figure 12-16, prompts you to specify a new parameter value.
  2. Choose the expression builder button that appears to the right of the Value field.
  3. In the expression builder, choose Available Column Bindings, choose List, then double-click CUSTOMERNUMBER. The expression builder displays the expression, row["CUSTOMERNUMBER"].

Choose OK to save the expression and close the expression builder.
  4. In Edit data set parameter binding, choose OK to accept the new parameter value. Dataset Parameter Binding displays the new value of row["CUSTOMERNUMBER"] for the CustID parameter.
6. Choose OK to save the changed data set parameter binding.
7. Preview the report. It should look like the one shown in Figure 12-19.

Now different order records appear for different customers. Not all customers have order records. To display only customers that have orders, you change the query for the customers report. This task is described later in Task 11: "Display only customers that have orders or payments."

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/sub-TutT9CreateOrdersSubRpt.html

### Task 9: Create the payments subreport

The payments subreport shows, in a row and column format, the payments that each customer made. It displays the payment date and amount paid. To iterate through the Payments data set rows and display them in a row and column format, you use a table element. This time, you use an alternate and quicker method to insert the table and the data set fields in the table.
1. Choose Layout to resume editing the report.
2. Choose Data Explorer, and expand Data Sets.
3. Drag the Payments data set, and drop it below the orders subreport, in the detail area of the list.

BIRT Report Designer inserts a table in the report, and places all the data set fields in the detail row of the table. BIRT Report Designer also inserts labels in the header row of the table. The report design should look like the one shown in Figure 12-20.
4. Sort the payment rows by payment date.
  1. Select the Payments table.
  2. In Property Editor, choose Sorting.
  3. In the Sort page, choose Add to create a sort expression.
  4. In New Sort Key, specify the following values, then choose OK:
    - In Key, select PAYMENTDATE from the drop-down list.
    - Use the default values for the other fields.
5. Preview the report. The report should look like the one shown in Figure 12-21.

The same payment records repeat for every customer because you specified a default value of 103 for customerNumber when you created the parameter, CustID, for the Payments data set. Just as you did for the orders subreport, you need to dynamically update the value of the CustID parameter for each customer in the master report.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/txt-DisplayingText.html

## Displaying Text

A report typically presents most of its information in textual format. In fact, it is safe to assume that all reports contain text. Even if a report consists primarily of charts or pictures, it uses text to label charts, display titles, describe the charts or pictures, and so on.

Textual information can be any of the following:
- Static text, which is text that the report displays exactly as you type it in the design. Use static text in a report title, column headings, or to write a summary about the report.
- String, number, or date values that are derived from data set fields. Typically, the majority of information in a report comes from data set fields.
- String, number, or date values that are derived from JavaScript expressions. Reports often contain information that is calculated, such as the report-generation date, or the number of records in a report table.

Textual information can be as short as a single word, or span multiple paragraphs, even pages. BIRT Report Designer handles all lengths of text elegantly. When you insert a textual element, you do not need to calculate an element size to make it large enough to display all the text. BIRT Report Designer dynamically adjusts the height of elements to accommodate their contents.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc/birt/txt-HowToUseADynamicTextElement.html

#### How to use a dynamic text element

1. Make sure the table or list in which you want to insert a dynamic text element is bound to the data set that contains the CLOB data. To verify or create the data set binding, perform the following tasks:
  1. Select the table or list.
  2. In Property Editor, choose the Binding tab.
  3. In the Binding page, in Data Set, select the data set. BIRT creates a column binding for each field in the data set.
2. Drag the dynamic text element from the palette, and drop it in the table or list.
3. In the expression builder, choose Available Column Bindings, choose the table under Sub-Category, then double-click the column binding that refers to the data set field that contains the CLOB data. Choose OK to save the expression.
4. In the layout editor, select the dynamic text element. In Property Editor, choose the Properties tab. Property Editor displays the properties of the dynamic text element.
5. Choose General properties, then choose one of the following values for Content type:
  - Auto

Choose this value if you do not know the format of the field contents. If the content contains HTML tags, BIRT Report Designer interprets it as HTML and displays the content correctly. If the content is plain text, BIRT Report Designer displays it correctly also.
  - HTML

Choose this value if you know that all the field contents are HTML.
  - Plain

Choose this value to display the field contents exactly as they appear in the data source. If the content contains HTML tags, BIRT Report Designer displays the HTML tags.
6. Preview the report to verify that the report displays the text from the specified data set field.
